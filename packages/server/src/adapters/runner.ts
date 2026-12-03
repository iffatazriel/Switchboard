import { exec } from 'node:child_process';
import crossSpawn from 'cross-spawn';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { getAllSettings } from '../db.js';
import { getGitDiff, listWorkspaceFiles, readWorkspaceFile, writeWorkspaceFile } from '../git.js';
import { callMcpTool, listMcpTools, type McpToolDef } from '../mcp/client.js';
import type {
  AgentConfig,
  ImageAttachment,
  McpServer,
  MemoryEntry,
  Message,
  Session,
  Skill,
  ToolStep,
} from '../types.js';
import { detectAgent } from './detector.js';

const execAsync = promisify(exec);

// Track active runs per session so user can Stop/Cancel anytime
const activeRuns = new Map<string, { abort: () => void }>();

// Pending human-in-the-loop tool approvals
const pendingApprovals = new Map<string, { sessionId: string; resolve: (approved: boolean) => void }>();

export function resolveApproval(approvalId: string, approved: boolean): boolean {
  const entry = pendingApprovals.get(approvalId);
  if (!entry) return false;
  pendingApprovals.delete(approvalId);
  entry.resolve(approved);
  return true;
}

export function stopSessionRun(sessionId: string): boolean {
  // Reject any pending approvals for this session so the run unblocks cleanly
  for (const [id, entry] of pendingApprovals.entries()) {
    if (entry.sessionId === sessionId) {
      pendingApprovals.delete(id);
      entry.resolve(false);
    }
  }
  const run = activeRuns.get(sessionId);
  if (!run) return false;
  run.abort();
  activeRuns.delete(sessionId);
  return true;
}

export interface RunContext {
  session: Session;
  workspacePath: string;
  agent: AgentConfig;
  prompt: string;
  includeDiff: boolean;
  attachments?: ImageAttachment[];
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
  | {
      type: 'approval_request';
      sessionId: string;
      approvalId: string;
      toolName: string;
      summary: string;
      args: string;
    }
  | { type: 'approval_resolved'; sessionId: string; approvalId: string; approved: boolean }
  | { type: 'done'; sessionId: string; content: string; steps: ToolStep[]; cliLog: string }
  | { type: 'error'; sessionId: string; message: string };

function needsApproval(permissionMode: Session['permissionMode'], toolName: string): boolean {
  if (permissionMode === 'full-auto') return false;
  if (toolName === 'list_files' || toolName === 'read_file') return false;
  if (permissionMode === 'auto-edit' && toolName === 'write_file') return false;
  return true;
}

async function requestUserApproval(
  ctx: RunContext,
  toolName: string,
  summary: string,
  rawArgs: string
): Promise<boolean> {
  const approvalId = `appr_${crypto.randomBytes(6).toString('hex')}`;
  ctx.onStream({
    type: 'approval_request',
    sessionId: ctx.session.id,
    approvalId,
    toolName,
    summary,
    args: rawArgs.slice(0, 1200),
  });
  const approved = await new Promise<boolean>((resolve) => {
    pendingApprovals.set(approvalId, { sessionId: ctx.session.id, resolve });
  });
  ctx.onStream({
    type: 'approval_resolved',
    sessionId: ctx.session.id,
    approvalId,
    approved,
  });
  return approved;
}

export async function buildPromptContext(ctx: RunContext): Promise<{
  systemContext: string;
  composedPrompt: string;
  contextSteps: ToolStep[];
}> {
  const sections: string[] = [];
  const steps: ToolStep[] = [];
  const caps = ctx.agent.capabilities;
  const appSettings = getAllSettings();

  if (appSettings.globalSystemPrompt?.trim()) {
    sections.push(`## Global User Instructions\n${appSettings.globalSystemPrompt.trim()}`);
  }

  // Capabilities + Reasoning Effort directives
  const enabledCaps = Object.entries(caps)
    .filter(([, v]) => v)
    .map(([k]) => k);
  sections.push(
    `## Session Controls\n- Workspace: ${ctx.workspacePath}\n- Branch: ${ctx.session.branch}\n- Permission Mode: ${ctx.session.permissionMode}\n- Reasoning Effort: ${ctx.session.reasoningEffort}\n- Enabled Capabilities: ${enabledCaps.join(', ') || 'chat-only'}`
  );

  // @file mentions auto-injection
  const mentionedFiles = Array.from(ctx.prompt.matchAll(/@([a-zA-Z0-9._/-]+\.[a-zA-Z0-9]+)/g)).map((m) => m[1]);
  const uniqueMentions = [...new Set(mentionedFiles)].slice(0, 6);
  if (uniqueMentions.length > 0 && caps.readFiles) {
    const fileBlocks: string[] = [];
    for (const rel of uniqueMentions) {
      const read = readWorkspaceFile(ctx.workspacePath, rel);
      if (read.ok) {
        const clipped = read.content.slice(0, 12000);
        fileBlocks.push(`### @${rel}\n\`\`\`\n${clipped}\n\`\`\``);
        steps.push({
          id: `ctx_file_${Date.now()}_${rel}`,
          kind: 'read',
          label: 'Read',
          target: rel,
          meta: `${clipped.split('\n').length} lines`,
          output: clipped.slice(0, 1800),
        });
      }
    }
    if (fileBlocks.length > 0) {
      sections.push(`## Mentioned Files\n${fileBlocks.join('\n\n')}`);
    }
  }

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

  if (ctx.mcps.length > 0 && caps.mcpTools) {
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

  if (ctx.includeDiff && caps.readFiles) {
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

  try {
    if (ctx.agent.kind === 'api') {
      return await runOpenAiCompatibleApi(ctx, systemContext, steps);
    }
    return await runLocalCliAgent(ctx, composedPrompt, steps);
  } finally {
    activeRuns.delete(ctx.session.id);
  }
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
      `1. Install CLI \`${ctx.agent.command}\` dan login akun langganan di mesin lokal, atau\n` +
      `2. Buka menu **Settings -> Agents** untuk arahkan path binary custom / ganti ke agent CLI lain atau API (Ollama / OpenRouter).`;
    const cliLog = `[agent-hub] binary '${ctx.agent.command}' tidak ditemukan di PATH.`;
    ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: cliLog + '\n' });
    ctx.onStream({ type: 'text_delta', sessionId: ctx.session.id, delta: msg });
    ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: msg, steps, cliLog });
    return { content: msg, steps, cliLog };
  }

  const effectiveModel = ctx.session.modelOverride || ctx.agent.model;
  const args = [...ctx.agent.args];
  if (effectiveModel && effectiveModel !== 'default' && !args.includes('--model') && !args.includes('-m')) {
    args.push('--model', effectiveModel);
  }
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
    meta: `${ctx.session.reasoningEffort} · running`,
  };
  steps.push(runStep);
  ctx.onStream({ type: 'step', sessionId: ctx.session.id, step: runStep });

  const headerLog = `[agent-hub:cli] cwd=${ctx.workspacePath} effort=${ctx.session.reasoningEffort}\n$ ${detection.resolvedPath} ${ctx.agent.args.join(' ')}\n`;
  ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: headerLog });

  return new Promise((resolve) => {
    const started = Date.now();
    let stdoutBuf = '';
    let stderrBuf = '';
    let cliLog = headerLog;
    let aborted = false;

    const child = crossSpawn(detection.resolvedPath!, args, {
      cwd: ctx.workspacePath,
      env: {
        ...process.env,
        ...ctx.agent.env,
        AGENT_HUB_REASONING_EFFORT: ctx.session.reasoningEffort,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    activeRuns.set(ctx.session.id, {
      abort: () => {
        aborted = true;
        child.kill('SIGTERM');
      },
    });

    child.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      stdoutBuf += text;
      cliLog += text;
      ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: text });
      ctx.onStream({ type: 'text_delta', sessionId: ctx.session.id, delta: text });
    });

    child.stderr?.on('data', (chunk: Buffer) => {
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
      runStep.meta = aborted ? `dihentikan · ${secs}s` : `exit ${code ?? 0} · ${secs}s`;
      runStep.output = (stdoutBuf || stderrBuf).slice(0, 4000);
      const finalContent = aborted
        ? `${stdoutBuf.trim()}${stdoutBuf.trim() ? '\n\n' : ''}_(Dihentikan oleh user)_`
        : stdoutBuf.trim() ||
          (stderrBuf.trim()
            ? `Proses selesai (exit ${code ?? 0}):\n\`\`\`\n${stderrBuf.trim().slice(0, 2000)}\n\`\`\``
            : `Proses selesai (exit ${code ?? 0}) tanpa output.`);
      ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: finalContent, steps, cliLog });
      resolve({ content: finalContent, steps, cliLog });
    });
  });
}

// Build OpenAI function-calling tools governed by agent capabilities
function buildAgentTools(agent: AgentConfig) {
  const tools: unknown[] = [];
  if (agent.capabilities.readFiles) {
    tools.push(
      {
        type: 'function',
        function: {
          name: 'list_files',
          description: 'List project files in the workspace directory.',
          parameters: { type: 'object', properties: {} },
        },
      },
      {
        type: 'function',
        function: {
          name: 'read_file',
          description: 'Read a text file relative to the workspace root.',
          parameters: {
            type: 'object',
            properties: { path: { type: 'string', description: 'Relative file path' } },
            required: ['path'],
          },
        },
      }
    );
  }
  if (agent.capabilities.editFiles) {
    tools.push({
      type: 'function',
      function: {
        name: 'write_file',
        description: 'Create or overwrite a file relative to the workspace root.',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string' },
            content: { type: 'string' },
          },
          required: ['path', 'content'],
        },
      },
    });
  }
  if (agent.capabilities.runShell) {
    tools.push({
      type: 'function',
      function: {
        name: 'run_shell',
        description: 'Execute a shell command inside the workspace directory.',
        parameters: {
          type: 'object',
          properties: { command: { type: 'string' } },
          required: ['command'],
        },
      },
    });
  }
  return tools;
}

async function executeAgentTool(
  workspacePath: string,
  name: string,
  rawArgs: string
): Promise<{ step: ToolStep; resultText: string }> {
  let args: Record<string, string> = {};
  try {
    args = JSON.parse(rawArgs || '{}');
  } catch {
    args = {};
  }

  if (name === 'list_files') {
    const files = listWorkspaceFiles(workspacePath, 150);
    const out = files.join('\n');
    return {
      step: { id: `tool_${Date.now()}_ls`, kind: 'search', label: 'List Files', target: `${files.length} files`, output: out.slice(0, 2000) },
      resultText: out,
    };
  }
  if (name === 'read_file') {
    const res = readWorkspaceFile(workspacePath, args.path || '');
    return {
      step: { id: `tool_${Date.now()}_rd`, kind: 'read', label: 'Read', target: args.path || '', meta: res.ok ? 'ok' : 'err', output: res.content.slice(0, 2000) },
      resultText: res.content.slice(0, 14000),
    };
  }
  if (name === 'write_file') {
    const res = writeWorkspaceFile(workspacePath, args.path || '', args.content || '');
    return {
      step: { id: `tool_${Date.now()}_wr`, kind: 'edit', label: 'Write', target: args.path || '', meta: res.ok ? 'saved' : 'err', output: res.message },
      resultText: res.message,
    };
  }
  if (name === 'run_shell') {
    const cmd = args.command || '';
    const appSettings = getAllSettings();
    const blocked = (appSettings.blockedCommands || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const matchedRule = blocked.find((pat) => cmd.toLowerCase().includes(pat.toLowerCase()));
    if (matchedRule) {
      return {
        step: { id: `tool_${Date.now()}_sh`, kind: 'run', label: 'Shell', target: cmd.slice(0, 80), meta: 'blocked', output: `Diblokir oleh aturan Settings: "${matchedRule}"` },
        resultText: `Command blocked by user safety settings rule: "${matchedRule}"`,
      };
    }
    const timeoutSec = Math.min(300, Math.max(5, Number(appSettings.shellTimeoutSec) || 25));
    try {
      const { stdout, stderr } = await execAsync(cmd, { cwd: workspacePath, timeout: timeoutSec * 1000, maxBuffer: 4 * 1024 * 1024 });
      const out = (stdout + (stderr ? `\n${stderr}` : '')).trim() || '(no output)';
      return {
        step: { id: `tool_${Date.now()}_sh`, kind: 'run', label: 'Shell', target: cmd.slice(0, 80), meta: 'exit 0', output: out.slice(0, 2500) },
        resultText: out.slice(0, 8000),
      };
    } catch (err: unknown) {
      const e = err as { stdout?: string; stderr?: string; message?: string };
      const out = ((e.stdout || '') + '\n' + (e.stderr || e.message || '')).trim();
      return {
        step: { id: `tool_${Date.now()}_sh`, kind: 'run', label: 'Shell', target: cmd.slice(0, 80), meta: 'error', output: out.slice(0, 2500) },
        resultText: `Error: ${out.slice(0, 6000)}`,
      };
    }
  }
  return {
    step: { id: `tool_${Date.now()}_unk`, kind: 'run', label: 'Tool', target: name, meta: 'unknown' },
    resultText: `Unknown tool ${name}`,
  };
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
      `Buka **Settings -> Agents**, lalu isi Base URL, API Key, dan klik **Muat Model** untuk memilih model otomatis.`;
    const cliLog = `[agent-hub:api] ${ctx.agent.name} belum punya API key / Base URL.`;
    ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: cliLog + '\n' });
    ctx.onStream({ type: 'text_delta', sessionId: ctx.session.id, delta: msg });
    ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: msg, steps, cliLog });
    return { content: msg, steps, cliLog };
  }

  const effectiveModel = ctx.session.modelOverride || ctx.agent.model;
  const endpoint = `${baseUrl}/chat/completions`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (ctx.agent.apiKey) headers['Authorization'] = `Bearer ${ctx.agent.apiKey}`;

  const controller = new AbortController();
  let aborted = false;
  activeRuns.set(ctx.session.id, {
    abort: () => {
      aborted = true;
      controller.abort();
    },
  });

  // Build initial messages (with multimodal images if vision capability enabled)
  const userContent: unknown =
    ctx.attachments && ctx.attachments.length > 0 && ctx.agent.capabilities.vision
      ? [
          { type: 'text', text: ctx.prompt },
          ...ctx.attachments.map((img) => ({
            type: 'image_url',
            image_url: { url: img.dataUrl },
          })),
        ]
      : ctx.prompt;

  const apiMessages: Record<string, unknown>[] = [];
  if (systemContext) {
    apiMessages.push({
      role: 'system',
      content: `You are a coding agent running inside Agent Hub on workspace ${ctx.workspacePath}.\nUse available tools when you need to inspect or modify repository files.\n\n${systemContext}`,
    });
  }
  apiMessages.push({ role: 'user', content: userContent });

  // Discover live MCP tools from active MCP servers when mcpTools capability is enabled
  const mcpToolMap = new Map<string, { server: McpServer; def: McpToolDef }>();
  const mcpOpenAiTools: unknown[] = [];
  if (ctx.mcps.length > 0 && ctx.agent.capabilities.mcpTools) {
    const discoveredLists = await Promise.all(
      ctx.mcps.map(async (srv) => {
        try {
          const defs = await listMcpTools(srv, ctx.workspacePath);
          return { srv, defs };
        } catch {
          return { srv, defs: [] as McpToolDef[] };
        }
      })
    );
    for (const { srv, defs } of discoveredLists) {
      const srvSlug = srv.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20);
      for (const def of defs.slice(0, 15)) {
        const fnName = `mcp__${srvSlug}__${def.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}`.slice(0, 64);
        mcpToolMap.set(fnName, { server: srv, def });
        mcpOpenAiTools.push({
          type: 'function',
          function: {
            name: fnName,
            description: `[MCP:${srv.name}] ${def.description || def.name}`,
            parameters: def.inputSchema || { type: 'object', properties: {} },
          },
        });
      }
    }
  }

  const tools = [...buildAgentTools(ctx.agent), ...mcpOpenAiTools];
  const cliHeader = `[agent-hub:api] POST ${endpoint} model=${effectiveModel} effort=${ctx.session.reasoningEffort} tools=${tools.length} (mcp=${mcpOpenAiTools.length})\n`;
  let cliLog = cliHeader;
  ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: cliHeader });

  const apiStep: ToolStep = {
    id: `api_call_${Date.now()}`,
    kind: 'run',
    label: 'API',
    target: `${effectiveModel || 'default'} · ${ctx.session.reasoningEffort}`,
    meta: 'streaming',
  };
  steps.push(apiStep);
  ctx.onStream({ type: 'step', sessionId: ctx.session.id, step: apiStep });

  const started = Date.now();
  let fullContent = '';

  try {
    const maxToolSteps = Math.min(30, Math.max(2, Number(getAllSettings().maxToolSteps) || 12));
    // Agentic tool loop
    for (let turn = 0; turn < maxToolSteps; turn++) {
      const payload: Record<string, unknown> = {
        model: effectiveModel,
        messages: apiMessages,
        stream: true,
      };
      if (tools.length > 0) {
        payload.tools = tools;
      }
      // Attach reasoning effort for providers that support it (OpenRouter / OpenAI reasoning models)
      if (baseUrl.includes('openrouter.ai')) {
        payload.reasoning = { effort: ctx.session.reasoningEffort === 'max' ? 'high' : ctx.session.reasoningEffort };
      } else if (baseUrl.includes('openai.com') && /^(o[1-9]|gpt-5)/i.test(effectiveModel)) {
        payload.reasoning_effort = ctx.session.reasoningEffort === 'max' ? 'high' : ctx.session.reasoningEffort;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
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
      let turnText = '';
      const toolCallsMap = new Map<number, { id: string; name: string; arguments: string }>();

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const chunkPayload = line.slice(5).trim();
          if (chunkPayload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(chunkPayload) as {
              choices?: {
                delta?: {
                  content?: string;
                  tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[];
                };
              }[];
            };
            const delta = parsed.choices?.[0]?.delta;
            if (delta?.content) {
              turnText += delta.content;
              fullContent += delta.content;
              cliLog += delta.content;
              ctx.onStream({ type: 'text_delta', sessionId: ctx.session.id, delta: delta.content });
              ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: delta.content });
            }
            if (Array.isArray(delta?.tool_calls)) {
              for (const tc of delta.tool_calls) {
                const prev = toolCallsMap.get(tc.index) || { id: tc.id || `call_${tc.index}`, name: '', arguments: '' };
                if (tc.id) prev.id = tc.id;
                if (tc.function?.name) prev.name += tc.function.name;
                if (tc.function?.arguments) prev.arguments += tc.function.arguments;
                toolCallsMap.set(tc.index, prev);
              }
            }
          } catch {
            // ignore keepalive / non-json chunk
          }
        }
      }

      const toolCalls = Array.from(toolCallsMap.values()).filter((t) => t.name);
      if (toolCalls.length === 0) {
        break;
      }

      // Append assistant tool_calls message and execute tools
      apiMessages.push({
        role: 'assistant',
        content: turnText || null,
        tool_calls: toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: { name: tc.name, arguments: tc.arguments },
        })),
      });

      for (const tc of toolCalls) {
        cliLog += `\n[tool] ${tc.name}(${tc.arguments})\n`;
        ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: `\n[tool] ${tc.name}\n` });

        // Human-in-the-loop approval check for permissionMode ('ask' / 'auto-edit')
        if (needsApproval(ctx.session.permissionMode, tc.name)) {
          const approved = await requestUserApproval(
            ctx,
            tc.name,
            tc.name === 'run_shell'
              ? `Jalankan command shell`
              : tc.name === 'write_file'
                ? `Tulis / ubah file workspace`
                : `Panggil tool ${tc.name}`,
            tc.arguments
          );
          if (!approved) {
            const rejStep: ToolStep = {
              id: `tool_${Date.now()}_rej`,
              kind: 'run',
              label: 'Ditolak',
              target: tc.name,
              meta: 'user rejected',
            };
            steps.push(rejStep);
            ctx.onStream({ type: 'step', sessionId: ctx.session.id, step: rejStep });
            apiMessages.push({
              role: 'tool',
              tool_call_id: tc.id,
              content: 'User rejected execution of this tool.',
            });
            continue;
          }
        }

        // Native MCP tool execution vs built-in workspace tool
        const mcpEntry = mcpToolMap.get(tc.name);
        let step: ToolStep;
        let resultText: string;
        if (mcpEntry) {
          let parsedArgs: Record<string, unknown> = {};
          try {
            parsedArgs = JSON.parse(tc.arguments || '{}');
          } catch {
            parsedArgs = {};
          }
          try {
            const out = await callMcpTool(mcpEntry.server, ctx.workspacePath, mcpEntry.def.name, parsedArgs);
            step = {
              id: `mcp_call_${Date.now()}`,
              kind: 'mcp',
              label: `MCP:${mcpEntry.server.name}`,
              target: mcpEntry.def.name,
              meta: 'ok',
              output: out.slice(0, 2500),
            };
            resultText = out.slice(0, 10000);
          } catch (err) {
            const errMsg = err instanceof Error ? err.message : String(err);
            step = {
              id: `mcp_call_${Date.now()}`,
              kind: 'mcp',
              label: `MCP:${mcpEntry.server.name}`,
              target: mcpEntry.def.name,
              meta: 'error',
              output: errMsg,
            };
            resultText = `MCP tool error: ${errMsg}`;
          }
        } else {
          const resTool = await executeAgentTool(ctx.workspacePath, tc.name, tc.arguments);
          step = resTool.step;
          resultText = resTool.resultText;
        }

        steps.push(step);
        ctx.onStream({ type: 'step', sessionId: ctx.session.id, step });
        apiMessages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: resultText,
        });
      }
    }

    const secs = ((Date.now() - started) / 1000).toFixed(1);
    apiStep.meta = `ok · ${secs}s`;
    const finalContent = fullContent.trim() || '(Respons kosong dari endpoint API)';
    ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: finalContent, steps, cliLog });
    return { content: finalContent, steps, cliLog };
  } catch (err) {
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    if (aborted) {
      apiStep.meta = `dihentikan · ${secs}s`;
      const finalContent = `${fullContent.trim()}${fullContent.trim() ? '\n\n' : ''}_(Dihentikan oleh user)_`;
      ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: finalContent, steps, cliLog });
      return { content: finalContent, steps, cliLog };
    }
    const msg = `Gagal terhubung ke ${endpoint}: ${err instanceof Error ? err.message : String(err)}`;
    apiStep.meta = 'error';
    apiStep.output = msg;
    cliLog += `[error] ${msg}\n`;
    ctx.onStream({ type: 'cli_chunk', sessionId: ctx.session.id, chunk: `[error] ${msg}\n` });
    ctx.onStream({ type: 'done', sessionId: ctx.session.id, content: msg, steps, cliLog });
    return { content: msg, steps, cliLog };
  }
}
