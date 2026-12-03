import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { exec } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { WebSocketServer, type WebSocket } from 'ws';
import os from 'node:os';
import {
  DATA_DIR,
  DB_PATH,
  addMessage,
  addPlanItem,
  addWorkspace,
  createSession,
  deleteAgent,
  deleteAutomation,
  deleteChannel,
  deleteLearningSuggestion,
  deleteMcpServer,
  deleteMemoryEntry,
  deletePlanItem,
  deleteSession,
  deleteSkill,
  getAgent,
  getAllSettings,
  getChannel,
  getSession,
  getWorkspace,
  listAgents,
  listAutomations,
  listChannels,
  listLearningSuggestions,
  listMcpServers,
  listMemoryEntries,
  listMessages,
  listPlanItems,
  listSessions,
  listSkills,
  listWorkspaces,
  setSettings,
  togglePlanItem,
  updateSession,
  upsertAgent,
  upsertAutomation,
  upsertChannel,
  upsertMcpServer,
  upsertMemoryEntry,
  upsertSkill,
} from './db.js';
import {
  acceptLearningSuggestion,
  dismissLearningSuggestion,
  extractLearningsFromSession,
  getLearningSettings,
} from './learning.js';
import { computeNextRunAt, runAutomationNow, startAutomationScheduler } from './automations.js';
import { handleInboundChannelMessage, startChannelPolling, testChannel } from './channels.js';
import {
  commitChanges,
  createGitWorktree,
  getCurrentBranch,
  getGitDiff,
  getGitStatus,
  listGitWorktrees,
  listWorkspaceFiles,
  readWorkspaceFile,
} from './git.js';
import { importMcpFromGithub, importSkillsFromGithub } from './github-import.js';
import {
  cloneGithubRepo,
  connectWithToken,
  disconnectGithub,
  getGithubStatus,
  getRepoInfo,
  listGithubRepos,
  pollDeviceFlow,
  pushAndCreatePr,
  startDeviceFlow,
  useGhCli,
} from './github.js';
import { detectAgent, detectAllAgents } from './adapters/detector.js';
import { fetchAvailableModels } from './adapters/models.js';
import { resolveApproval, runAgent, stopSessionRun, type StreamEvent } from './adapters/runner.js';
import { listMcpTools } from './mcp/client.js';
import { attachPtyToWebSocket, killTerminal, ptyBackend } from './pty.js';
import type { ImageAttachment } from './types.js';
import { bearerFrom, isAllowedHost, isAllowedOrigin, isUpgradeAuthorized, tokensMatch, AUTH_TOKEN } from './security.js';

const execAsync = promisify(exec);
const PORT = Number(process.env.PORT || 4310);

const app = new Hono();
const HOST = process.env.SWITCHBOARD_HOST || '127.0.0.1';
const PUBLIC_API = new Set(['/api/health', '/api/auth/session']);

// Reject requests addressed to non-loopback hostnames (DNS rebinding protection)
app.use('*', async (c, next) => {
  if (!isAllowedHost(c.req.header('host'))) return c.text('Host not allowed', 403);
  await next();
});
app.use('/api/*', cors({ origin: (origin) => (isAllowedOrigin(origin) ? origin : null), allowHeaders: ['Content-Type', 'Authorization', 'X-Switchboard-Token'] }));
app.use('/api/*', async (c, next) => {
  if (c.req.method === 'OPTIONS' || PUBLIC_API.has(c.req.path)) return next();
  const token =
    c.req.header('x-switchboard-token') || bearerFrom(c.req.header('authorization')) || c.req.query('key') || '';
  if (!tokensMatch(token)) return c.json({ error: 'Unauthorized' }, 401);
  await next();
});

// Hands the local token to the Switchboard UI. Cross-site pages cannot read it (no CORS), and
// rebinding is blocked by the Host check above.
app.get('/api/auth/session', (c) => {
  const site = c.req.header('sec-fetch-site');
  if (site ? site !== 'same-origin' && site !== 'none' : !isAllowedOrigin(c.req.header('origin'))) {
    return c.json({ error: 'Forbidden' }, 403);
  }
  c.header('Cache-Control', 'no-store');
  return c.json({ token: AUTH_TOKEN });
});

// WebSocket subscribers
const wsClients = new Set<WebSocket>();
function broadcast(event: StreamEvent) {
  const payload = JSON.stringify(event);
  for (const client of wsClients) {
    if (client.readyState === 1) {
      client.send(payload);
    }
  }
}

app.get('/api/health', (c) => c.json({ ok: true, port: PORT, version: '0.1.0' }));

// Workspaces
app.get('/api/workspaces', (c) => c.json(listWorkspaces()));
app.post('/api/workspaces', async (c) => {
  const body = await c.req.json<{ path: string; name?: string }>();
  if (!body.path?.trim()) return c.json({ error: 'Path wajib diisi' }, 400);
  return c.json(addWorkspace(body.path, body.name), 201);
});

// Agents + live CLI binary detection
app.get('/api/agents', async (c) => {
  const agents = listAgents();
  const detections = await detectAllAgents(agents);
  return c.json(
    agents.map((a) => ({
      ...a,
      // Mask API key in list response while keeping a boolean indicator
      hasApiKey: Boolean(a.apiKey),
      apiKey: a.apiKey ? '••••••••' : '',
      detection: detections[a.id],
    }))
  );
});

app.post('/api/agents', async (c) => {
  const body = await c.req.json();
  if (!body.name || !body.kind) return c.json({ error: 'name & kind wajib diisi' }, 400);
  // Preserve existing apiKey if masked placeholder sent back
  if (body.apiKey === '••••••••') delete body.apiKey;
  const saved = upsertAgent(body);
  const detections = await detectAllAgents([saved]);
  return c.json({ ...saved, hasApiKey: Boolean(saved.apiKey), apiKey: saved.apiKey ? '••••••••' : '', detection: detections[saved.id] });
});

app.delete('/api/agents/:id', (c) => {
  const ok = deleteAgent(c.req.param('id'));
  return c.json({ ok });
});

app.get('/api/agents/:id/models', async (c) => {
  const agent = getAgent(c.req.param('id'));
  if (!agent) return c.json({ error: 'Agent tidak ditemukan' }, 404);
  const result = await fetchAvailableModels(agent);
  return c.json(result);
});

// Sessions
app.get('/api/sessions', (c) => {
  const workspaceId = c.req.query('workspaceId');
  return c.json(listSessions(workspaceId));
});

app.post('/api/sessions', async (c) => {
  const body = await c.req.json<{ workspaceId: string; title?: string; agentId?: string }>();
  const ws = getWorkspace(body.workspaceId) || listWorkspaces()[0];
  if (!ws) return c.json({ error: 'Workspace tidak ditemukan' }, 404);
  const branch = await getCurrentBranch(ws.path);
  const session = createSession({
    workspaceId: ws.id,
    title: body.title,
    branch,
    agentId: body.agentId,
  });
  return c.json(session, 201);
});

app.patch('/api/sessions/:id', async (c) => {
  const body = await c.req.json();
  const updated = updateSession(c.req.param('id'), body);
  if (!updated) return c.json({ error: 'Session tidak ditemukan' }, 404);
  return c.json(updated);
});

app.delete('/api/sessions/:id', (c) => {
  return c.json({ ok: deleteSession(c.req.param('id')) });
});

// Messages & Run
app.get('/api/sessions/:id/messages', (c) => {
  return c.json(listMessages(c.req.param('id')));
});

app.post('/api/sessions/:id/handoff', async (c) => {
  const sessionId = c.req.param('id');
  const session = getSession(sessionId);
  if (!session) return c.json({ error: 'Session tidak ditemukan' }, 404);
  const body = await c.req.json<{ toAgentId: string; note?: string }>();
  const fromAgent = getAgent(session.agentId);
  const toAgent = getAgent(body.toAgentId);
  if (!toAgent) return c.json({ error: 'Target agent tidak ditemukan' }, 404);

  const updated = updateSession(sessionId, { agentId: toAgent.id });
  const msg = addMessage({
    sessionId,
    role: 'handoff',
    agentId: toAgent.id,
    fromAgentId: fromAgent?.id ?? session.agentId,
    content: body.note?.trim() || `Konteks sesi, memory & diff dioper ke ${toAgent.name}`,
  });
  return c.json({ session: updated, message: msg });
});

app.post('/api/sessions/:id/stop', (c) => {
  const stopped = stopSessionRun(c.req.param('id'));
  return c.json({ ok: stopped });
});

app.post('/api/sessions/:id/worktree', async (c) => {
  const sessionId = c.req.param('id');
  const session = getSession(sessionId);
  if (!session) return c.json({ error: 'Session tidak ditemukan' }, 404);
  const ws = getWorkspace(session.workspaceId);
  if (!ws) return c.json({ error: 'Workspace tidak ditemukan' }, 404);
  const body = await c.req.json<{ branch?: string }>().catch(() => ({ branch: undefined }));
  const branchName = body.branch?.trim() || `agent/${sessionId.slice(-6)}`;
  const res = await createGitWorktree(ws.path, branchName);
  if (!res.ok) return c.json({ error: res.message }, 400);
  const updated = updateSession(sessionId, { worktreePath: res.worktreePath, branch: res.branch });
  return c.json({ session: updated, worktreePath: res.worktreePath, branch: res.branch, message: res.message });
});

app.post('/api/sessions/:id/run', async (c) => {
  const sessionId = c.req.param('id');
  const session = getSession(sessionId);
  if (!session) return c.json({ error: 'Session tidak ditemukan' }, 404);

  const ws = getWorkspace(session.workspaceId);
  if (!ws) return c.json({ error: 'Workspace tidak ditemukan' }, 404);

  const body = await c.req.json<{
    prompt: string;
    agentId?: string;
    includeDiff?: boolean;
    skillIds?: string[];
    attachments?: ImageAttachment[];
  }>();
  const prompt = body.prompt?.trim();
  if (!prompt) return c.json({ error: 'Prompt kosong' }, 400);

  const agentId = body.agentId || session.agentId;
  const agent = getAgent(agentId);
  if (!agent) return c.json({ error: 'Agent tidak ditemukan' }, 404);

  // Auto-title session on first user message
  const priorMessages = listMessages(sessionId);
  if (priorMessages.length === 0 && session.title === 'Sesi Baru') {
    updateSession(sessionId, {
      title: prompt.slice(0, 48) + (prompt.length > 48 ? '...' : ''),
      agentId,
    });
  } else if (agentId !== session.agentId) {
    updateSession(sessionId, { agentId });
  }

  const attachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 4) : [];
  const userMsg = addMessage({ sessionId, role: 'user', content: prompt, attachments });

  // Collect active skills (including any /slug mentioned in prompt)
  const allSkills = listSkills();
  const explicitIds = new Set([...(body.skillIds || []), ...session.activeSkillIds]);
  const slashMatches = Array.from(prompt.matchAll(/\/([a-z0-9-_]+)/gi)).map((m) => m[1].toLowerCase());
  const activeSkills = allSkills.filter(
    (s) => s.enabled && (explicitIds.has(s.id) || slashMatches.includes(s.slug.toLowerCase()))
  );

  // Collect active MCP servers for this session
  const mcpIdSet = new Set(session.activeMcpIds);
  const activeMcps = listMcpServers().filter((m) => m.enabled && mcpIdSet.has(m.id));

  // Collect Global + Workspace Memory
  const memories = listMemoryEntries(ws.id);

  const activeSession = getSession(sessionId)!;
  const effectiveCwd = activeSession.worktreePath || ws.path;

  const result = await runAgent({
    session: activeSession,
    workspacePath: effectiveCwd,
    agent,
    prompt,
    includeDiff: body.includeDiff ?? true,
    attachments,
    history: priorMessages,
    skills: activeSkills,
    mcps: activeMcps,
    memories,
    onStream: broadcast,
  });

  const agentMsg = addMessage({
    sessionId,
    role: 'agent',
    agentId: agent.id,
    content: result.content,
    steps: result.steps,
    cliLog: result.cliLog,
  });

  let newLearnings: ReturnType<typeof extractLearningsFromSession>['created'] = [];
  try {
    const learned = extractLearningsFromSession(sessionId);
    newLearnings = learned.created;
  } catch {
    // non-fatal learning loop
  }

  return c.json({
    session: getSession(sessionId),
    userMessage: userMsg,
    agentMessage: agentMsg,
    learnings: newLearnings,
  });
});

// Plan checklist per session
app.get('/api/sessions/:id/plan', (c) => c.json(listPlanItems(c.req.param('id'))));
app.post('/api/sessions/:id/plan', async (c) => {
  const { text } = await c.req.json<{ text: string }>();
  if (!text?.trim()) return c.json({ error: 'Teks plan kosong' }, 400);
  return c.json(addPlanItem(c.req.param('id'), text), 201);
});
app.patch('/api/plan/:itemId', async (c) => {
  const { done } = await c.req.json<{ done: boolean }>();
  return c.json({ ok: togglePlanItem(c.req.param('itemId'), Boolean(done)) });
});
app.delete('/api/plan/:itemId', (c) => c.json({ ok: deletePlanItem(c.req.param('itemId')) }));

// Skills
app.get('/api/skills', (c) => c.json(listSkills()));
app.post('/api/skills', async (c) => {
  const body = await c.req.json();
  if (!body.slug || !body.name || !body.content) return c.json({ error: 'slug, name, content wajib diisi' }, 400);
  return c.json(upsertSkill(body));
});
app.post('/api/skills/import-github', async (c) => {
  const { url } = await c.req.json<{ url: string }>();
  if (!url?.trim()) return c.json({ error: 'Link repo GitHub wajib diisi' }, 400);
  try {
    const candidates = await importSkillsFromGithub(url);
    const saved = candidates.map((item) =>
      upsertSkill({
        slug: item.slug,
        name: item.name,
        description: item.description,
        content: item.content,
        sourceRepo: item.sourceRepo,
        enabled: true,
      })
    );
    return c.json({ imported: saved.length, skills: saved });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});
app.delete('/api/skills/:id', (c) => c.json({ ok: deleteSkill(c.req.param('id')) }));

// MCP Servers
app.get('/api/mcp', (c) => c.json(listMcpServers()));
app.post('/api/mcp', async (c) => {
  const body = await c.req.json();
  if (!body.name || !body.transport) return c.json({ error: 'name & transport wajib diisi' }, 400);
  return c.json(upsertMcpServer(body));
});
app.post('/api/mcp/import-github', async (c) => {
  const { url } = await c.req.json<{ url: string }>();
  if (!url?.trim()) return c.json({ error: 'Link repo GitHub wajib diisi' }, 400);
  try {
    const candidates = await importMcpFromGithub(url);
    const saved = candidates.map((item) =>
      upsertMcpServer({
        name: item.name,
        transport: item.transport,
        command: item.command,
        args: item.args,
        url: item.url,
        env: item.env,
        sourceRepo: item.sourceRepo,
        enabled: true,
      })
    );
    return c.json({ imported: saved.length, servers: saved, notes: candidates.map((x) => x.note) });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});
app.post('/api/approvals/:id', async (c) => {
  const { approved } = await c.req.json<{ approved: boolean }>();
  return c.json({ ok: resolveApproval(c.req.param('id'), Boolean(approved)) });
});

app.post('/api/mcp/:id/test', async (c) => {
  const id = c.req.param('id');
  const srv = listMcpServers().find((m) => m.id === id);
  if (!srv) return c.json({ ok: false, error: 'MCP server tidak ditemukan' }, 404);
  const ws = listWorkspaces()[0];
  try {
    const tools = await listMcpTools(srv, ws?.path || process.cwd());
    return c.json({ ok: true, count: tools.length, tools });
  } catch (err) {
    return c.json({ ok: false, count: 0, tools: [], error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/mcp/:id', (c) => c.json({ ok: deleteMcpServer(c.req.param('id')) }));

// Memory
app.get('/api/memory', (c) => {
  const workspaceId = c.req.query('workspaceId');
  return c.json(listMemoryEntries(workspaceId));
});
app.post('/api/memory', async (c) => {
  const body = await c.req.json();
  if (!body.title || !body.content) return c.json({ error: 'title & content wajib diisi' }, 400);
  return c.json(upsertMemoryEntry(body));
});
app.delete('/api/memory/:id', (c) => c.json({ ok: deleteMemoryEntry(c.req.param('id')) }));

// Settings (mask sensitive tokens on read, preserve when masked placeholder sent back)
function maskSettings(raw: Record<string, string>): Record<string, string> {
  const out = { ...raw };
  if (out.githubToken) out.githubToken = '••••••••';
  return out;
}

app.get('/api/settings', (c) => c.json(maskSettings(getAllSettings())));
app.post('/api/settings', async (c) => {
  const body = await c.req.json<Record<string, string>>();
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(body)) {
    if (k === 'githubToken' && v === '••••••••') continue;
    clean[k] = String(v ?? '');
  }
  return c.json(maskSettings(setSettings(clean)));
});

// System Info & Sanitized JSON Export
app.get('/api/system/info', (c) => {
  let dbSizeBytes = 0;
  try {
    dbSizeBytes = fs.statSync(DB_PATH).size;
  } catch {
    dbSizeBytes = 0;
  }
  return c.json({
    app: 'Switchboard',
    version: '0.1.0',
    nodeVersion: process.version,
    platform: `${os.platform()} ${os.arch()}`,
    port: Number(process.env.PORT || 4310),
    dataDir: DATA_DIR,
    dbPath: DB_PATH,
    dbSizeBytes,
    uptimeSec: Math.round(process.uptime()),
    counts: {
      workspaces: listWorkspaces().length,
      sessions: listSessions().length,
      agents: listAgents().length,
      skills: listSkills().length,
      mcpServers: listMcpServers().length,
      memories: listMemoryEntries().length,
      automations: listAutomations().length,
      channels: listChannels().length,
      pendingLearnings: listLearningSuggestions('pending').length,
    },
  });
});

app.get('/api/system/export', (c) => {
  const settings = maskSettings(getAllSettings());
  delete settings.githubToken;
  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'Switchboard',
    version: '0.1.0',
    settings,
    workspaces: listWorkspaces(),
    skills: listSkills(),
    mcpServers: listMcpServers().map((m) => ({ ...m, env: {} })),
    memories: listMemoryEntries(),
    automations: listAutomations(),
    channels: listChannels().map((ch) => ({ ...ch, botToken: '' })),
  };
  return c.json(payload);
});

// Auto-Memory & Auto-Skill Learning Loop
app.get('/api/learning/settings', (c) => c.json(getLearningSettings()));
app.post('/api/learning/settings', async (c) => {
  const body = await c.req.json<{
    autoMemoryEnabled?: boolean;
    autoSkillEnabled?: boolean;
    autoSaveLearnings?: boolean;
  }>();
  const patch: Record<string, string> = {};
  if (typeof body.autoMemoryEnabled === 'boolean') patch.autoMemoryEnabled = String(body.autoMemoryEnabled);
  if (typeof body.autoSkillEnabled === 'boolean') patch.autoSkillEnabled = String(body.autoSkillEnabled);
  if (typeof body.autoSaveLearnings === 'boolean') patch.autoSaveLearnings = String(body.autoSaveLearnings);
  setSettings(patch);
  return c.json(getLearningSettings());
});
app.get('/api/learning/suggestions', (c) => {
  const status = c.req.query('status') as 'pending' | 'accepted' | 'dismissed' | undefined;
  return c.json(listLearningSuggestions(status));
});
app.post('/api/sessions/:id/learn', (c) => {
  const result = extractLearningsFromSession(c.req.param('id'), { force: true });
  return c.json(result);
});
app.post('/api/learning/suggestions/:id/accept', (c) => {
  return c.json(acceptLearningSuggestion(c.req.param('id')));
});
app.post('/api/learning/suggestions/:id/dismiss', (c) => {
  return c.json({ ok: dismissLearningSuggestion(c.req.param('id')) });
});
app.delete('/api/learning/suggestions/:id', (c) => {
  return c.json({ ok: deleteLearningSuggestion(c.req.param('id')) });
});

// Automations (Cron / Interval Scheduler)
app.get('/api/automations', (c) => c.json(listAutomations()));
app.post('/api/automations', async (c) => {
  const body = await c.req.json();
  if (!body.name || !body.prompt) return c.json({ error: 'name & prompt wajib diisi' }, 400);
  const wsId = body.workspaceId || listWorkspaces()[0]?.id || '';
  const agId = body.agentId || listAgents()[0]?.id || 'claude-cli';
  const scheduleKind = body.scheduleKind || 'interval';
  const scheduleExpr = body.scheduleExpr || '60m';
  const saved = upsertAutomation({
    ...body,
    workspaceId: wsId,
    agentId: agId,
    scheduleKind,
    scheduleExpr,
    nextRunAt: computeNextRunAt(scheduleKind, scheduleExpr),
  });
  return c.json(saved);
});
app.post('/api/automations/:id/run', async (c) => {
  const res = await runAutomationNow(c.req.param('id'), broadcast);
  return c.json(res, res.ok ? 200 : 400);
});
app.delete('/api/automations/:id', (c) => c.json({ ok: deleteAutomation(c.req.param('id')) }));

// Channels Gateway (Telegram, Discord, Slack, Webhook)
app.get('/api/channels', (c) => {
  return c.json(
    listChannels().map((ch) => ({
      ...ch,
      hasBotToken: Boolean(ch.botToken),
      botToken: ch.botToken ? '••••••••' : '',
    }))
  );
});
app.post('/api/channels', async (c) => {
  const body = await c.req.json();
  if (!body.name || !body.kind) return c.json({ error: 'name & kind wajib diisi' }, 400);
  if (body.botToken === '••••••••') delete body.botToken;
  const wsId = body.workspaceId || listWorkspaces()[0]?.id || '';
  const agId = body.agentId || listAgents()[0]?.id || 'claude-cli';
  const saved = upsertChannel({
    ...body,
    workspaceId: wsId,
    agentId: agId,
  });
  return c.json({
    ...saved,
    hasBotToken: Boolean(saved.botToken),
    botToken: saved.botToken ? '••••••••' : '',
  });
});
app.post('/api/channels/:id/test', async (c) => {
  const res = await testChannel(c.req.param('id'));
  return c.json(res, res.ok ? 200 : 400);
});
app.post('/api/channels/:id/inbound', async (c) => {
  const ch = getChannel(c.req.param('id'));
  if (!ch) return c.json({ ok: false, error: 'Channel tidak ditemukan' }, 404);
  if (!ch.enabled) return c.json({ ok: false, error: 'Channel sedang nonaktif' }, 400);
  const body = await c.req.json<{ prompt?: string; text?: string; sender?: string }>();
  const text = (body.prompt || body.text || '').trim();
  if (!text) return c.json({ ok: false, error: 'prompt/text wajib diisi' }, 400);
  const res = await handleInboundChannelMessage(ch, text, broadcast, body.sender);
  return c.json(res, res.ok ? 200 : 400);
});
app.delete('/api/channels/:id', (c) => c.json({ ok: deleteChannel(c.req.param('id')) }));

function resolveWorkingDir(workspaceId?: string, sessionId?: string): string | null {
  if (sessionId) {
    const sess = getSession(sessionId);
    if (sess?.worktreePath) return sess.worktreePath;
  }
  const ws = getWorkspace(workspaceId || '') || listWorkspaces()[0];
  return ws?.path || null;
}

// GitHub account + repos + PRs
app.get('/api/github/status', async (c) => c.json(await getGithubStatus()));
app.post('/api/github/token', async (c) => {
  const body = await c.req.json<{ token?: string }>();
  const res = await connectWithToken(body.token || '');
  return c.json(res, res.ok ? 200 : 400);
});
app.post('/api/github/gh-cli', async (c) => {
  useGhCli();
  return c.json(await getGithubStatus());
});
app.post('/api/github/disconnect', (c) => {
  disconnectGithub();
  return c.json({ ok: true });
});
app.post('/api/github/device/start', async (c) => {
  const res = await startDeviceFlow();
  return c.json(res, res.ok ? 200 : 400);
});
app.post('/api/github/device/poll', async (c) => {
  const body = await c.req.json<{ deviceCode?: string }>();
  return c.json(await pollDeviceFlow(body.deviceCode || ''));
});
app.get('/api/github/repos', async (c) => c.json(await listGithubRepos(c.req.query('q') || '')));
app.post('/api/github/clone', async (c) => {
  const body = await c.req.json<{ fullName?: string }>();
  const res = await cloneGithubRepo(body.fullName || '');
  if (!res.ok || !res.path) return c.json(res, 400);
  const workspace = addWorkspace(res.path, (body.fullName || '').split('/')[1]);
  return c.json({ ...res, workspace });
});
app.get('/api/github/repo', async (c) => {
  const cwd = resolveWorkingDir(c.req.query('workspaceId'), c.req.query('sessionId'));
  if (!cwd) return c.json({ linked: false, pulls: [] });
  return c.json(await getRepoInfo(cwd));
});
app.post('/api/github/pr', async (c) => {
  const body = await c.req.json<{
    workspaceId?: string;
    sessionId?: string;
    title: string;
    body?: string;
    base?: string;
    draft?: boolean;
    commitMessage?: string;
  }>();
  const cwd = resolveWorkingDir(body.workspaceId, body.sessionId);
  if (!cwd) return c.json({ ok: false, error: 'Workspace tidak ditemukan', log: '' }, 400);
  const res = await pushAndCreatePr(cwd, body);
  return c.json(res, res.ok ? 200 : 400);
});

// Git & Workspace Files
app.get('/api/git/worktrees', async (c) => {
  const ws = getWorkspace(c.req.query('workspaceId') || '') || listWorkspaces()[0];
  if (!ws) return c.json({ worktrees: [] });
  return c.json({ worktrees: await listGitWorktrees(ws.path) });
});

app.get('/api/git/status', async (c) => {
  const cwd = resolveWorkingDir(c.req.query('workspaceId'), c.req.query('sessionId'));
  if (!cwd) return c.json({ isRepo: false, branch: 'no-git', files: [] });
  return c.json(await getGitStatus(cwd));
});

app.get('/api/git/diff', async (c) => {
  const cwd = resolveWorkingDir(c.req.query('workspaceId'), c.req.query('sessionId'));
  if (!cwd) return c.json({ diff: '' });
  return c.json({ diff: await getGitDiff(cwd) });
});

app.post('/api/git/commit', async (c) => {
  const body = await c.req.json<{ workspaceId?: string; sessionId?: string; message: string }>();
  const cwd = resolveWorkingDir(body.workspaceId, body.sessionId);
  if (!cwd) return c.json({ ok: false, output: 'Workspace tidak ditemukan' }, 404);
  return c.json(await commitChanges(cwd, body.message));
});

app.get('/api/git/files', (c) => {
  const cwd = resolveWorkingDir(c.req.query('workspaceId'), c.req.query('sessionId'));
  if (!cwd) return c.json({ files: [] });
  return c.json({ files: listWorkspaceFiles(cwd) });
});

app.get('/api/git/file', (c) => {
  const cwd = resolveWorkingDir(c.req.query('workspaceId'), c.req.query('sessionId'));
  const filePath = c.req.query('path') || '';
  if (!cwd || !filePath) return c.json({ ok: false, content: '' }, 400);
  return c.json(readWorkspaceFile(cwd, filePath));
});

app.get('/api/terminals/backend', async (c) => c.json({ backend: await ptyBackend(), platform: process.platform }));
app.delete('/api/terminals/:id', (c) => c.json({ ok: killTerminal(c.req.param('id')) }));

// Local Terminal Command Execution (scoped to workspace/worktree cwd)
app.post('/api/terminal/exec', async (c) => {
  const body = await c.req.json<{ workspaceId?: string; sessionId?: string; command: string }>();
  const cwd = resolveWorkingDir(body.workspaceId, body.sessionId);
  if (!cwd) return c.json({ ok: false, output: 'Workspace tidak ditemukan' }, 404);
  const cmd = body.command?.trim();
  if (!cmd) return c.json({ ok: false, output: '' }, 400);
  try {
    const { stdout, stderr } = await execAsync(cmd, {
      cwd,
      timeout: 20000,
      maxBuffer: 4 * 1024 * 1024,
    });
    return c.json({ ok: true, output: (stdout + stderr).trim() || '(selesai)' });
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    return c.json({
      ok: false,
      output: ((e.stdout || '') + (e.stderr || '') || e.message || 'Command gagal').trim(),
    });
  }
});

// Serve bundled production SPA when running via `npx switchboard-dev` or production server
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const candidateWebDirs = [
  process.env.SWITCHBOARD_WEB_DIR,
  path.resolve(__dirname, '../web'),
  path.resolve(__dirname, '../../web/dist'),
].filter((d): d is string => Boolean(d));
const STATIC_WEB_DIR = candidateWebDirs.find((d) => fs.existsSync(path.join(d, 'index.html'))) || null;

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

if (STATIC_WEB_DIR) {
  app.get('*', (c) => {
    const reqPath = c.req.path;
    if (reqPath.startsWith('/api/') || reqPath === '/api') {
      return c.json({ error: 'Not found' }, 404);
    }
    const safeRel = reqPath.replace(/^\/+/, '');
    const candidate = path.resolve(STATIC_WEB_DIR, safeRel);
    if (safeRel && candidate.startsWith(STATIC_WEB_DIR + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const ext = path.extname(candidate).toLowerCase();
      return c.body(fs.readFileSync(candidate), 200, {
        'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
        'Cache-Control': safeRel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
    }
    const indexHtml = fs.readFileSync(path.join(STATIC_WEB_DIR, 'index.html'));
    return c.body(indexHtml, 200, { 'Content-Type': 'text/html; charset=utf-8' });
  });
}

const server = serve({ fetch: app.fetch, port: PORT, hostname: HOST }, () => {
  console.log(`[switchboard:server] listening on http://${HOST}:${PORT}`);
});

// Start background Automation Scheduler & Telegram Channel Poller
startAutomationScheduler(broadcast);
startChannelPolling(broadcast);

const wssEvents = new WebSocketServer({ noServer: true });
wssEvents.on('connection', (ws) => {
  wsClients.add(ws);
  ws.on('close', () => wsClients.delete(ws));
});

const wssPty = new WebSocketServer({ noServer: true });
wssPty.on('connection', (ws, req) => {
  const url = new URL(req.url || '/ws/pty', 'http://localhost');
  const workspaceId = url.searchParams.get('workspaceId') || undefined;
  const sessionId = url.searchParams.get('sessionId') || undefined;
  const cwd = resolveWorkingDir(workspaceId, sessionId) || process.cwd();
  const agentId = url.searchParams.get('agentId') || '';
  const rawId = url.searchParams.get('termId') || `${sessionId || workspaceId || 'default'}:shell`;
  const termId = rawId.replace(/[^A-Za-z0-9_:.-]/g, '').slice(0, 120);
  const cols = Number(url.searchParams.get('cols')) || undefined;
  const rows = Number(url.searchParams.get('rows')) || undefined;

  if (!agentId) {
    attachPtyToWebSocket(ws, { termId, cwd, cols, rows });
    return;
  }
  const agent = getAgent(agentId);
  if (!agent || agent.kind === 'api') {
    ws.send(`\r\n[pty] Agent ${agentId} bukan agent CLI.\r\n`);
    ws.close();
    return;
  }
  void detectAgent(agent).then((det) => {
    if (!det.installed || !det.resolvedPath) {
      ws.send(`\r\n[pty] ${agent.name} belum terpasang (\`${agent.command}\` tidak ditemukan di PATH).\r\n`);
      ws.close();
      return;
    }
    attachPtyToWebSocket(ws, {
      termId,
      cwd,
      cols,
      rows,
      command: { file: det.resolvedPath, args: [], env: agent.env },
    });
  });
});

server.on('upgrade', (request, socket, head) => {
  if (!isUpgradeAuthorized(request)) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }
  const pathname = new URL(request.url || '/', 'http://localhost').pathname;
  if (pathname === '/ws/pty') {
    wssPty.handleUpgrade(request, socket, head, (ws) => {
      wssPty.emit('connection', ws, request);
    });
  } else if (pathname === '/ws') {
    wssEvents.handleUpgrade(request, socket, head, (ws) => {
      wssEvents.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});
