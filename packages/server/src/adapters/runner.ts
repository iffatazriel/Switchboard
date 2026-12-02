import { spawn } from 'node:child_process';
import { getGitDiff } from '../git.js';
import type { AgentConfig, McpServer, MemoryEntry, Message, Session, Skill, ToolStep } from '../types.js';
import { detectAgent } from './detector.js';

export interface RunContext {
  session: Session;
  workspacePath: string;
  agent: AgentConfig;
  prompt: string;
  includeDiff: boolean;
  history: Message[];
  skills: Skill[];
  mcps: McpServer[];
  memories: MemoryEntry[];
  onStream: (event: StreamEvent) => void;
}

export type StreamEvent =
  | { type: 'start'; sessionId: string; agentId: string }
  | { type: 'step'; sessionId: string; step: ToolStep }
  | { type: 'text_delta'; sessionId: string; delta: string }
  | { type: 'cli_chunk'; sessionId: string; chunk: string }
  | { type: 'done'; sessionId: string; content: string; steps: ToolStep[]; cliLog: string }
  | { type: 'error'; sessionId: string; message: string };

export async function buildPromptContext(ctx: RunContext): Promise<{
  systemContext: string;
  composedPrompt: string;
  contextSteps: ToolStep[];
}> {
  const sections: string[] = [];
  const steps: ToolStep[] = [];

  if (ctx.memories.length > 0) {
    sections.push(
      '## Workspace & Global Memory\n' +
        ctx.memories.map((m) => `- **${m.title}** (${m.scope}): ${m.content}`).join('\n')
    );
    steps.push({
      id: `ctx_mem_${Date.now()}`,
      kind: 'context',
      label: 'Memory',
      target: `${ctx.memories.length} catatan aktif`,
      meta: 'injected',
      output: ctx.memories.map((m) => `[${m.scope}] ${m.title}: ${m.content}`).join('\n'),
    });
  }

  if (ctx.skills.length > 0) {
    sections.push(
      '## Active Skills\n' +
        ctx.skills.map((s) => `### /${s.slug} — ${s.name}\n${s.content}`).join('\n\n')
    );
    steps.push({
      id: `ctx_skill_${Date.now()}`,
      kind: 'context',
      label: 'Skills',
      target: ctx.skills.map((s) => `/${s.slug}`).join(', '),
      meta: `${ctx.skills.length} aktif`,
      output: ctx.skills.map((s) => `/${s.slug}: ${s.description || s.name}`).join('\n'),
    });
  }

  if (ctx.mcps.length > 0) {
    sections.push(
      '## Configured MCP Servers for this Session\n' +
        ctx.mcps
          .map((m) =>
            m.transport === 'stdio'
              ? `- ${m.name} (stdio): ${m.command} ${m.args.join(' ')}`
              : `- ${m.name} (sse): ${m.url}`
          )
          .join('\n')
    );
    steps.push({
      id: `ctx_mcp_${Date.now()}`,
      kind: 'mcp',
      label: 'MCP',
      target: ctx.mcps.map((m) => m.name).join(', '),
      meta: `${ctx.mcps.length} on`,
      output: ctx.mcps
        .map((m) => `${m.name} (${m.transport}): ${m.transport === 'stdio' ? `${m.command} ${m.args.join(' ')}` : m.url}`)
        .join('\n'),
    });
  }

  if (ctx.includeDiff) {
    const diff = await getGitDiff(ctx.workspacePath);
    if (diff.trim()) {
      const clipped = diff.slice(0, 12000);
      sections.push(`## Current Git Diff\n\`\`\`diff\n${clipped}\n\`\`\``);
      steps.push({
        id: `ctx_diff_${Date.now()}`,
        kind: 'read',
        label: 'Git Diff',
        target: ctx.session.branch,
        meta: `${clipped.split('\n').length} lines`,
        output: clipped.slice(0, 2000),
      });
    }
  }

  // Recent thread summary for cross-agent handoff continuity
  const recent = ctx.history.slice(-8);
  if (recent.length > 0) {
    const transcript = recent
      .map((m) => {
        if (m.role === 'handoff') return `[Handoff] ${m.content}`;
        const speaker = m.role === 'user' ? 'User' : `Agent(${m.agentId || 'unknown'})`;
        return `${speaker}: ${m.content.slice(0, 1200)}`;
      })
      .join('\n\n');
    sections.push(`## Prior Session Thread (Handoff Context)\n${transcript}`);
  }

  const systemContext = sections.join('\n\n');
  const composedPrompt = systemContext
    ? `${systemContext}\n\n## Current User Instruction\n${ctx.prompt}`
    : ctx.prompt;

  return { systemContext, composedPrompt, contextSteps: steps };
}

export async function runAgent(ctx: RunContext): Promise<{
  content: string;
  steps: ToolStep[];
  cliLog: string;
}> {
  ctx.onStream({ type: 'start', sessionId: ctx.session.id, agentId: ctx.agent.id });

  const { systemContext, composedPrompt, contextSteps } = await buildPromptContext(ctx);
  const steps: ToolStep[] = [...contextSteps];
  for (const s of contextSteps) {
    ctx.onStream({ type: 'step', sessionId: ctx.session.id, step: s });
  }

  if (ctx.agent.kind === 'api') {
    return runOpenAiCompatibleApi(ctx, systemContext, steps);
  }
  return runLocalCliAgent(ctx, composedPrompt, steps);
}

async function runLocalCliAgent(
  ctx: RunContext,
  composedPrompt: string,
  steps: ToolStep[]
): Promise<{ content: string; steps: ToolStep[]; cliLog: string }> {
  const detection = await detectAgent(ctx.agent);
  if (!detection.installed || !detection.resolvedPath) {
    const msg =
      `Binary lokal \`${ctx.agent.command}\` belum ditemukan di PATH mesin ini.\n\n` +
      `Cara mengaktifkan **${ctx.agent.name}**:\n` +
      `1. Install CLI \`${ctx.agent.command}\` di mesin lokal, atau\n` +
      `2. Buka menu **Settings -> Agents** untuk arahkan path binary custom / ganti ke agent CLI lain atau API (Ollama / OpenRouter).`;
    const cliLog = `[agent-hub] binary '${ctx.agent.command}' tidak ditemukan di PATH.`;
    ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: cliLog + '\n' });
    ctx.onStream({ type: 'text_delta', sessionId: ctx.session.id, delta: msg });
    ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: msg, steps, cliLog });
    return { content: msg, steps, cliLog };
  }

  const args = [...ctx.agent.args];
  if (ctx.agent.promptFlag) {
    args.push(ctx.agent.promptFlag, composedPrompt);
  } else {
    args.push(composedPrompt);
  }

  const runStep: ToolStep = {
    id: `cli_run_${Date.now()}`,
    kind: 'run',
    label: 'CLI',
    target: `${ctx.agent.command} ${ctx.agent.args.join(' ')}`.trim(),
    meta: 'running',
  };
  steps.push(runStep);
  ctx.onStream({ type: 'step', sessionId: ctx.session.id, step: runStep });

  const headerLog = `[agent-hub:cli] cwd=${ctx.workspacePath}\n$ ${detection.resolvedPath} ${ctx.agent.args.join(' ')}\n`;
  ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: headerLog });

  return new Promise((resolve) => {
    const started = Date.now();
    let stdoutBuf = '';
    let stderrBuf = '';
    let cliLog = headerLog;

    const child = spawn(detection.resolvedPath!, args, {
      cwd: ctx.workspacePath,
      env: { ...process.env, ...ctx.agent.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    child.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      stdoutBuf += text;
      cliLog += text;
      ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: text });
      ctx.onStream({ type: 'text_delta', sessionId: ctx.session.id, delta: text });
    });

    child.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      stderrBuf += text;
      cliLog += text;
      ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: text });
    });

    child.on('error', (err) => {
      const errText = `Gagal menjalankan ${ctx.agent.command}: ${err.message}`;
      cliLog += `\n[error] ${errText}\n`;
      runStep.meta = 'error';
      runStep.output = errText;
      ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: errText, steps, cliLog });
      resolve({ content: errText, steps, cliLog });
    });

    child.on('close', (code) => {
      const secs = ((Date.now() - started) / 1000).toFixed(1);
      runStep.meta = `exit ${code ?? 0} · ${secs}s`;
      runStep.output = (stdoutBuf || stderrBuf).slice(0, 4000);
      const finalContent =
        stdoutBuf.trim() ||
        (stderrBuf.trim()
          ? `Proses selesai (exit ${code ?? 0}):\n\`\`\`\n${stderrBuf.trim().slice(0, 2000)}\n\`\`\``
          : `Proses selesai (exit ${code ?? 0}) tanpa output.`);
      ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: finalContent, steps, cliLog });
      resolve({ content: finalContent, steps, cliLog });
    });
  });
}

async function runOpenAiCompatibleApi(
  ctx: RunContext,
  systemContext: string,
  steps: ToolStep[]
): Promise<{ content: string; steps: ToolStep[]; cliLog: string }> {
  const baseUrl = ctx.agent.baseUrl.replace(/\/+$/, '');
  const isLocal = baseUrl.includes('127.0.0.1') || baseUrl.includes('localhost');
  if (!baseUrl || (!isLocal && !ctx.agent.apiKey)) {
    const msg =
      `Adapter API **${ctx.agent.name}** belum dikonfigurasi lengkap.\n\n` +
      `Buka **Settings -> Agents**, lalu isi Base URL, Model, dan API Key untuk mulai memakai adapter ini.`;
    const cliLog = `[agent-hub:api] ${ctx.agent.name} belum punya API key / Base URL.`;
    ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: cliLog + '\n' });
    ctx.onStream({ type: 'text_delta', sessionId: ctx.session.id, delta: msg });
    ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: msg, steps, cliLog });
    return { content: msg, steps, cliLog };
  }

  const endpoint = `${baseUrl}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (ctx.agent.apiKey) {
    headers['Authorization'] = `Bearer ${ctx.agent.apiKey}`;
  }

  const apiMessages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [];
  if (systemContext) {
    apiMessages.push({
      role: 'system',
      content: `You are a coding agent running inside Agent Hub on workspace ${ctx.workspacePath}.\n\n${systemContext}`,
    });
  }
  apiMessages.push({ role: 'user', content: ctx.prompt });

  const cliHeader = `[agent-hub:api] POST ${endpoint} model=${ctx.agent.model}\n`;
  let cliLog = cliHeader;
  ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: cliHeader });

  const apiStep: ToolStep = {
    id: `api_call_${Date.now()}`,
    kind: 'run',
    label: 'API',
    target: `${ctx.agent.model || 'default'} @ ${baseUrl}`,
    meta: 'streaming',
  };
  steps.push(apiStep);
  ctx.onStream({ type: 'step', sessionId: ctx.session.id, step: apiStep });

  const started = Date.now();
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: ctx.agent.model,
        messages: apiMessages,
        stream: true,
      }),
    });

    if (!res.ok || !res.body) {
      const errBody = await res.text().catch(() => '');
      const msg = `Endpoint API mengembalikan HTTP ${res.status}: ${errBody.slice(0, 600)}`;
      apiStep.meta = `HTTP ${res.status}`;
      apiStep.output = msg;
      cliLog += `[error] ${msg}\n`;
      ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: `[error] ${msg}\n` });
      ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: msg, steps, cliLog });
      return { content: msg, steps, cliLog };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let content = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: { delta?: { content?: string } }[];
          };
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            content += delta;
            cliLog += delta;
            ctx.onStream({ type: 'text_delta', sessionId: ctx.session.id, delta });
            ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: delta });
          }
        } catch {
          // ignore keepalive / non-json chunk
        }
      }
    }

    const secs = ((Date.now() - started) / 1000).toFixed(1);
    apiStep.meta = `ok · ${secs}s`;
    const finalContent = content.trim() || '(Respons kosong dari endpoint API)';
    ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: finalContent, steps, cliLog });
    return { content: finalContent, steps, cliLog };
  } catch (err) {
    const msg = `Gagal terhubung ke ${endpoint}: ${err instanceof Error ? err.message : String(err)}`;
    apiStep.meta = 'error';
    apiStep.output = msg;
    cliLog += `[error] ${msg}\n`;
    ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: `[error] ${msg}\n` });
    ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: msg, steps, cliLog });
    return { content: msg, steps, cliLog };
  }
}
