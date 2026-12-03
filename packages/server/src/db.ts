import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  DEFAULT_CAPABILITIES,
  type AgentCapabilities,
  type AgentConfig,
  type AutomationJob,
  type ChannelConfig,
  type ChannelKind,
  type ImageAttachment,
  type LearningSuggestion,
  type McpServer,
  type MemoryEntry,
  type Message,
  type PermissionMode,
  type PlanItem,
  type ReasoningEffort,
  type ScheduleKind,
  type Session,
  type Skill,
  type ToolStep,
  type Workspace,
} from './types.js';

export const DATA_DIR = process.env.SWITCHBOARD_DATA_DIR
  ? path.resolve(process.env.SWITCHBOARD_DATA_DIR)
  : path.resolve(process.cwd(), '.data');
fs.mkdirSync(DATA_DIR, { recursive: true });
export const DB_PATH = path.join(DATA_DIR, 'agent-hub.sqlite');

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    path TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    logo TEXT NOT NULL,
    kind TEXT NOT NULL,
    command TEXT NOT NULL DEFAULT '',
    args_json TEXT NOT NULL DEFAULT '[]',
    prompt_flag TEXT NOT NULL DEFAULT '',
    base_url TEXT NOT NULL DEFAULT '',
    api_key TEXT NOT NULL DEFAULT '',
    model TEXT NOT NULL DEFAULT '',
    env_json TEXT NOT NULL DEFAULT '{}',
    enabled INTEGER NOT NULL DEFAULT 1,
    is_builtin INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    title TEXT NOT NULL,
    branch TEXT NOT NULL DEFAULT 'main',
    agent_id TEXT NOT NULL,
    permission_mode TEXT NOT NULL DEFAULT 'auto-edit',
    active_mcp_ids_json TEXT NOT NULL DEFAULT '[]',
    active_skill_ids_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    agent_id TEXT,
    from_agent_id TEXT,
    content TEXT NOT NULL,
    steps_json TEXT NOT NULL DEFAULT '[]',
    cli_log TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS plan_items (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    text TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS skills (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    source_repo TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS mcp_servers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    transport TEXT NOT NULL DEFAULT 'stdio',
    command TEXT NOT NULL DEFAULT '',
    args_json TEXT NOT NULL DEFAULT '[]',
    url TEXT NOT NULL DEFAULT '',
    env_json TEXT NOT NULL DEFAULT '{}',
    source_repo TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS memory_entries (
    id TEXT PRIMARY KEY,
    scope TEXT NOT NULL DEFAULT 'global',
    workspace_id TEXT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS learning_suggestions (
    id TEXT PRIMARY KEY,
    session_id TEXT,
    workspace_id TEXT,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    slug TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS automations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    workspace_id TEXT NOT NULL,
    agent_id TEXT NOT NULL,
    prompt TEXT NOT NULL,
    schedule_kind TEXT NOT NULL DEFAULT 'interval',
    schedule_expr TEXT NOT NULL DEFAULT '60m',
    channel_id TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    last_run_at TEXT,
    last_status TEXT NOT NULL DEFAULT 'idle',
    last_output TEXT NOT NULL DEFAULT '',
    next_run_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS channels (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    webhook_url TEXT NOT NULL DEFAULT '',
    bot_token TEXT NOT NULL DEFAULT '',
    chat_id TEXT NOT NULL DEFAULT '',
    workspace_id TEXT NOT NULL,
    agent_id TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    inbound_enabled INTEGER NOT NULL DEFAULT 0,
    last_activity_at TEXT,
    last_error TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
`);

// Safe migrations for existing SQLite databases
for (const alter of [
  "ALTER TABLE skills ADD COLUMN source_repo TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE mcp_servers ADD COLUMN source_repo TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE agents ADD COLUMN capabilities_json TEXT NOT NULL DEFAULT '{}'",
  "ALTER TABLE sessions ADD COLUMN model_override TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE sessions ADD COLUMN reasoning_effort TEXT NOT NULL DEFAULT 'medium'",
  "ALTER TABLE sessions ADD COLUMN worktree_path TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE messages ADD COLUMN attachments_json TEXT NOT NULL DEFAULT '[]'",
]) {
  try {
    db.exec(alter);
  } catch {
    // column already exists
  }
}

export function uid(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function now(): string {
  return new Date().toISOString();
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// Seed built-in agent definitions (idempotent)
const BUILTIN_AGENTS: Omit<AgentConfig, 'apiKey' | 'env' | 'capabilities'>[] = [
  {
    id: 'claude-cli',
    name: 'Claude Code',
    logo: 'claude',
    kind: 'cli',
    command: 'claude',
    args: ['--print'],
    promptFlag: '',
    baseUrl: '',
    model: '',
    enabled: true,
    isBuiltin: true,
  },
  {
    id: 'commandcode-cli',
    name: 'Command Code',
    logo: 'commandcode',
    kind: 'acp',
    command: 'cmd',
    args: ['--headless'],
    promptFlag: '-p',
    baseUrl: '',
    model: '',
    enabled: true,
    isBuiltin: true,
  },
  {
    id: 'codex-cli',
    name: 'Codex',
    logo: 'codex',
    kind: 'cli',
    command: 'codex',
    args: ['exec'],
    promptFlag: '',
    baseUrl: '',
    model: '',
    enabled: true,
    isBuiltin: true,
  },
  {
    id: 'gemini-cli',
    name: 'Gemini CLI',
    logo: 'gemini',
    kind: 'cli',
    command: 'gemini',
    args: [],
    promptFlag: '-p',
    baseUrl: '',
    model: '',
    enabled: true,
    isBuiltin: true,
  },
  {
    id: 'opencode-cli',
    name: 'OpenCode',
    logo: 'opencode',
    kind: 'acp',
    command: 'opencode',
    args: ['run'],
    promptFlag: '',
    baseUrl: '',
    model: '',
    enabled: true,
    isBuiltin: true,
  },
  {
    id: 'ollama-api',
    name: 'Ollama',
    logo: 'ollama',
    kind: 'api',
    command: '',
    args: [],
    promptFlag: '',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5-coder:latest',
    enabled: true,
    isBuiltin: true,
  },
  {
    id: 'openrouter-api',
    name: 'OpenRouter',
    logo: 'openrouter',
    kind: 'api',
    command: '',
    args: [],
    promptFlag: '',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'anthropic/claude-sonnet-4',
    enabled: true,
    isBuiltin: true,
  },
];

const insertAgentStmt = db.prepare(`
  INSERT OR IGNORE INTO agents (
    id, name, logo, kind, command, args_json, prompt_flag, base_url, api_key, model, env_json, enabled, is_builtin
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

for (const a of BUILTIN_AGENTS) {
  insertAgentStmt.run(
    a.id,
    a.name,
    a.logo,
    a.kind,
    a.command,
    JSON.stringify(a.args),
    a.promptFlag,
    a.baseUrl,
    '',
    a.model,
    '{}',
    a.enabled ? 1 : 0,
    1
  );
}

// Ensure at least one real workspace exists (defaults to project root)
const wsCount = (db.prepare('SELECT COUNT(*) as c FROM workspaces').get() as { c: number }).c;
if (wsCount === 0) {
  const defaultPath = process.env.SWITCHBOARD_DEFAULT_WORKSPACE
    ? path.resolve(process.env.SWITCHBOARD_DEFAULT_WORKSPACE)
    : path.resolve(process.cwd(), '../..');
  const resolved = fs.existsSync(defaultPath) ? defaultPath : process.cwd();
  const wsId = uid('ws');
  db.prepare('INSERT INTO workspaces (id, name, path, created_at) VALUES (?, ?, ?, ?)').run(
    wsId,
    path.basename(resolved),
    resolved,
    now()
  );
  // Create 1 clean initial session
  const sessId = uid('sess');
  db.prepare(`
    INSERT INTO sessions (id, workspace_id, title, branch, agent_id, permission_mode, active_mcp_ids_json, active_skill_ids_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, '[]', '[]', ?, ?)
  `).run(sessId, wsId, 'Sesi Baru', 'master', 'claude-cli', 'auto-edit', now(), now());
}

// =========================================================================
// REPOSITORY HELPERS
// =========================================================================

export function listWorkspaces(): Workspace[] {
  const rows = db.prepare('SELECT * FROM workspaces ORDER BY created_at ASC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    path: String(r.path),
    createdAt: String(r.created_at),
  }));
}

export function getWorkspace(id: string): Workspace | null {
  const r = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    name: String(r.name),
    path: String(r.path),
    createdAt: String(r.created_at),
  };
}

export function addWorkspace(dirPath: string, name?: string): Workspace {
  const resolved = path.resolve(dirPath);
  const existing = db.prepare('SELECT * FROM workspaces WHERE path = ?').get(resolved) as Record<string, unknown> | undefined;
  if (existing) {
    return {
      id: String(existing.id),
      name: String(existing.name),
      path: String(existing.path),
      createdAt: String(existing.created_at),
    };
  }
  const id = uid('ws');
  const wsName = (name?.trim() || path.basename(resolved)) || 'workspace';
  const createdAt = now();
  db.prepare('INSERT INTO workspaces (id, name, path, created_at) VALUES (?, ?, ?, ?)').run(id, wsName, resolved, createdAt);
  return { id, name: wsName, path: resolved, createdAt };
}

export function listAgents(): AgentConfig[] {
  const rows = db.prepare('SELECT * FROM agents ORDER BY is_builtin DESC, name ASC').all() as Record<string, unknown>[];
  return rows.map(mapAgent);
}

export function getAgent(id: string): AgentConfig | null {
  const r = db.prepare('SELECT * FROM agents WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return r ? mapAgent(r) : null;
}

function mapAgent(r: Record<string, unknown>): AgentConfig {
  const rawCaps = safeJson<Partial<AgentCapabilities>>(r.capabilities_json, {});
  return {
    id: String(r.id),
    name: String(r.name),
    logo: String(r.logo),
    kind: String(r.kind) as AgentConfig['kind'],
    command: String(r.command),
    args: safeJson<string[]>(r.args_json, []),
    promptFlag: String(r.prompt_flag),
    baseUrl: String(r.base_url),
    apiKey: String(r.api_key),
    model: String(r.model),
    env: safeJson<Record<string, string>>(r.env_json, {}),
    capabilities: { ...DEFAULT_CAPABILITIES, ...rawCaps },
    enabled: Boolean(r.enabled),
    isBuiltin: Boolean(r.is_builtin),
  };
}

export function upsertAgent(input: Partial<AgentConfig> & { name: string; kind: AgentConfig['kind'] }): AgentConfig {
  const id = input.id?.trim() || uid('agent');
  const existing = getAgent(id);
  const merged: AgentConfig = {
    id,
    name: input.name.trim(),
    logo: input.logo || existing?.logo || (input.kind === 'api' ? 'openrouter' : 'opencode'),
    kind: input.kind,
    command: input.command ?? existing?.command ?? '',
    args: input.args ?? existing?.args ?? [],
    promptFlag: input.promptFlag ?? existing?.promptFlag ?? '',
    baseUrl: input.baseUrl ?? existing?.baseUrl ?? '',
    apiKey: input.apiKey !== undefined ? input.apiKey : (existing?.apiKey ?? ''),
    model: input.model ?? existing?.model ?? '',
    env: input.env ?? existing?.env ?? {},
    capabilities: {
      ...DEFAULT_CAPABILITIES,
      ...(existing?.capabilities ?? {}),
      ...(input.capabilities ?? {}),
    },
    enabled: input.enabled ?? existing?.enabled ?? true,
    isBuiltin: existing?.isBuiltin ?? false,
  };

  db.prepare(`
    INSERT INTO agents (id, name, logo, kind, command, args_json, prompt_flag, base_url, api_key, model, env_json, capabilities_json, enabled, is_builtin)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      logo = excluded.logo,
      kind = excluded.kind,
      command = excluded.command,
      args_json = excluded.args_json,
      prompt_flag = excluded.prompt_flag,
      base_url = excluded.base_url,
      api_key = excluded.api_key,
      model = excluded.model,
      env_json = excluded.env_json,
      capabilities_json = excluded.capabilities_json,
      enabled = excluded.enabled
  `).run(
    merged.id,
    merged.name,
    merged.logo,
    merged.kind,
    merged.command,
    JSON.stringify(merged.args),
    merged.promptFlag,
    merged.baseUrl,
    merged.apiKey,
    merged.model,
    JSON.stringify(merged.env),
    JSON.stringify(merged.capabilities),
    merged.enabled ? 1 : 0,
    merged.isBuiltin ? 1 : 0
  );
  return merged;
}

export function deleteAgent(id: string): boolean {
  const res = db.prepare('DELETE FROM agents WHERE id = ? AND is_builtin = 0').run(id);
  return res.changes > 0;
}

export function listSessions(workspaceId?: string): Session[] {
  const rows = (
    workspaceId
      ? db.prepare('SELECT * FROM sessions WHERE workspace_id = ? ORDER BY updated_at DESC').all(workspaceId)
      : db.prepare('SELECT * FROM sessions ORDER BY updated_at DESC').all()
  ) as Record<string, unknown>[];
  return rows.map(mapSession);
}

export function getSession(id: string): Session | null {
  const r = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return r ? mapSession(r) : null;
}

function mapSession(r: Record<string, unknown>): Session {
  return {
    id: String(r.id),
    workspaceId: String(r.workspace_id),
    title: String(r.title),
    branch: String(r.branch),
    agentId: String(r.agent_id),
    modelOverride: String(r.model_override || ''),
    reasoningEffort: (String(r.reasoning_effort || 'medium') as ReasoningEffort) || 'medium',
    worktreePath: String(r.worktree_path || ''),
    permissionMode: String(r.permission_mode) as PermissionMode,
    activeMcpIds: safeJson<string[]>(r.active_mcp_ids_json, []),
    activeSkillIds: safeJson<string[]>(r.active_skill_ids_json, []),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function createSession(input: {
  workspaceId: string;
  title?: string;
  branch?: string;
  agentId?: string;
}): Session {
  const id = uid('sess');
  const ts = now();
  const settings = getAllSettings();
  const title = input.title?.trim() || 'Sesi Baru';
  const branch = input.branch?.trim() || 'main';
  const agentId = input.agentId || settings.defaultAgentId || 'claude-cli';
  const permMode = (['ask', 'auto-edit', 'full-auto'].includes(settings.defaultPermissionMode || '')
    ? settings.defaultPermissionMode
    : 'auto-edit') as PermissionMode;
  const effort = (['low', 'medium', 'high', 'max'].includes(settings.defaultReasoningEffort || '')
    ? settings.defaultReasoningEffort
    : 'medium') as ReasoningEffort;
  // Enable currently enabled MCP servers by default for new sessions
  const enabledMcps = listMcpServers().filter((m) => m.enabled).map((m) => m.id);
  db.prepare(`
    INSERT INTO sessions (id, workspace_id, title, branch, agent_id, reasoning_effort, permission_mode, active_mcp_ids_json, active_skill_ids_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?)
  `).run(id, input.workspaceId, title, branch, agentId, effort, permMode, JSON.stringify(enabledMcps), ts, ts);
  return getSession(id)!;
}

export function updateSession(
  id: string,
  patch: Partial<
    Pick<
      Session,
      | 'title'
      | 'branch'
      | 'agentId'
      | 'modelOverride'
      | 'reasoningEffort'
      | 'worktreePath'
      | 'permissionMode'
      | 'activeMcpIds'
      | 'activeSkillIds'
    >
  >
): Session | null {
  const cur = getSession(id);
  if (!cur) return null;
  const next: Session = {
    ...cur,
    ...patch,
    updatedAt: now(),
  };
  db.prepare(`
    UPDATE sessions
    SET title = ?, branch = ?, agent_id = ?, model_override = ?, reasoning_effort = ?, worktree_path = ?, permission_mode = ?, active_mcp_ids_json = ?, active_skill_ids_json = ?, updated_at = ?
    WHERE id = ?
  `).run(
    next.title,
    next.branch,
    next.agentId,
    next.modelOverride,
    next.reasoningEffort,
    next.worktreePath,
    next.permissionMode,
    JSON.stringify(next.activeMcpIds),
    JSON.stringify(next.activeSkillIds),
    next.updatedAt,
    id
  );
  return next;
}

export function deleteSession(id: string): boolean {
  const res = db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
  return res.changes > 0;
}

export function listMessages(sessionId: string): Message[] {
  const rows = db
    .prepare('SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC')
    .all(sessionId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    sessionId: String(r.session_id),
    role: String(r.role) as Message['role'],
    agentId: r.agent_id ? String(r.agent_id) : null,
    fromAgentId: r.from_agent_id ? String(r.from_agent_id) : null,
    content: String(r.content),
    steps: safeJson<ToolStep[]>(r.steps_json, []),
    cliLog: String(r.cli_log || ''),
    attachments: safeJson<ImageAttachment[]>(r.attachments_json, []),
    createdAt: String(r.created_at),
  }));
}

export function addMessage(input: {
  sessionId: string;
  role: Message['role'];
  agentId?: string | null;
  fromAgentId?: string | null;
  content: string;
  steps?: ToolStep[];
  cliLog?: string;
  attachments?: ImageAttachment[];
}): Message {
  const id = uid('msg');
  const createdAt = now();
  db.prepare(`
    INSERT INTO messages (id, session_id, role, agent_id, from_agent_id, content, steps_json, cli_log, attachments_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.sessionId,
    input.role,
    input.agentId ?? null,
    input.fromAgentId ?? null,
    input.content,
    JSON.stringify(input.steps ?? []),
    input.cliLog ?? '',
    JSON.stringify(input.attachments ?? []),
    createdAt
  );
  db.prepare('UPDATE sessions SET updated_at = ? WHERE id = ?').run(createdAt, input.sessionId);
  return {
    id,
    sessionId: input.sessionId,
    role: input.role,
    agentId: input.agentId ?? null,
    fromAgentId: input.fromAgentId ?? null,
    content: input.content,
    steps: input.steps ?? [],
    cliLog: input.cliLog ?? '',
    attachments: input.attachments ?? [],
    createdAt,
  };
}

// Plan items
export function listPlanItems(sessionId: string): PlanItem[] {
  const rows = db
    .prepare('SELECT * FROM plan_items WHERE session_id = ? ORDER BY sort_order ASC, id ASC')
    .all(sessionId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    sessionId: String(r.session_id),
    text: String(r.text),
    done: Boolean(r.done),
    sortOrder: Number(r.sort_order),
  }));
}

export function addPlanItem(sessionId: string, text: string): PlanItem {
  const id = uid('plan');
  const maxOrder = (
    db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM plan_items WHERE session_id = ?').get(sessionId) as {
      m: number;
    }
  ).m;
  db.prepare('INSERT INTO plan_items (id, session_id, text, done, sort_order) VALUES (?, ?, ?, 0, ?)').run(
    id,
    sessionId,
    text.trim(),
    maxOrder + 1
  );
  return { id, sessionId, text: text.trim(), done: false, sortOrder: maxOrder + 1 };
}

export function togglePlanItem(id: string, done: boolean): boolean {
  const res = db.prepare('UPDATE plan_items SET done = ? WHERE id = ?').run(done ? 1 : 0, id);
  return res.changes > 0;
}

export function deletePlanItem(id: string): boolean {
  const res = db.prepare('DELETE FROM plan_items WHERE id = ?').run(id);
  return res.changes > 0;
}

// Skills
export function listSkills(): Skill[] {
  const rows = db.prepare('SELECT * FROM skills ORDER BY created_at DESC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    description: String(r.description),
    content: String(r.content),
    sourceRepo: String(r.source_repo || ''),
    enabled: Boolean(r.enabled),
    createdAt: String(r.created_at),
  }));
}

export function upsertSkill(input: Partial<Skill> & { slug: string; name: string; content: string }): Skill {
  const slug = input.slug
    .trim()
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/[^a-z0-9-_]/g, '-');
  const existingBySlug = db.prepare('SELECT id, created_at FROM skills WHERE slug = ?').get(slug) as
    | { id: string; created_at: string }
    | undefined;
  const id = input.id?.trim() || existingBySlug?.id || uid('skill');
  const createdAt = input.createdAt || existingBySlug?.created_at || now();
  const enabled = input.enabled ?? true;
  const sourceRepo = (input.sourceRepo || '').trim();
  db.prepare(`
    INSERT INTO skills (id, slug, name, description, content, source_repo, enabled, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      slug = excluded.slug,
      name = excluded.name,
      description = excluded.description,
      content = excluded.content,
      source_repo = excluded.source_repo,
      enabled = excluded.enabled
  `).run(
    id,
    slug,
    input.name.trim(),
    (input.description || '').trim(),
    input.content,
    sourceRepo,
    enabled ? 1 : 0,
    createdAt
  );
  return {
    id,
    slug,
    name: input.name.trim(),
    description: (input.description || '').trim(),
    content: input.content,
    sourceRepo,
    enabled,
    createdAt,
  };
}

export function deleteSkill(id: string): boolean {
  return db.prepare('DELETE FROM skills WHERE id = ?').run(id).changes > 0;
}

// MCP Servers
export function listMcpServers(): McpServer[] {
  const rows = db.prepare('SELECT * FROM mcp_servers ORDER BY created_at DESC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    transport: String(r.transport) as McpServer['transport'],
    command: String(r.command),
    args: safeJson<string[]>(r.args_json, []),
    url: String(r.url),
    env: safeJson<Record<string, string>>(r.env_json, {}),
    sourceRepo: String(r.source_repo || ''),
    enabled: Boolean(r.enabled),
    createdAt: String(r.created_at),
  }));
}

export function upsertMcpServer(input: Partial<McpServer> & { name: string; transport: 'stdio' | 'sse' }): McpServer {
  const id = input.id?.trim() || uid('mcp');
  const createdAt = input.createdAt || now();
  const enabled = input.enabled ?? true;
  const item: McpServer = {
    id,
    name: input.name.trim(),
    transport: input.transport,
    command: (input.command || '').trim(),
    args: input.args ?? [],
    url: (input.url || '').trim(),
    env: input.env ?? {},
    sourceRepo: (input.sourceRepo || '').trim(),
    enabled,
    createdAt,
  };
  db.prepare(`
    INSERT INTO mcp_servers (id, name, transport, command, args_json, url, env_json, source_repo, enabled, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      transport = excluded.transport,
      command = excluded.command,
      args_json = excluded.args_json,
      url = excluded.url,
      env_json = excluded.env_json,
      source_repo = excluded.source_repo,
      enabled = excluded.enabled
  `).run(
    item.id,
    item.name,
    item.transport,
    item.command,
    JSON.stringify(item.args),
    item.url,
    JSON.stringify(item.env),
    item.sourceRepo,
    item.enabled ? 1 : 0,
    item.createdAt
  );
  return item;
}

export function deleteMcpServer(id: string): boolean {
  return db.prepare('DELETE FROM mcp_servers WHERE id = ?').run(id).changes > 0;
}

// Memory entries
export function listMemoryEntries(workspaceId?: string): MemoryEntry[] {
  const rows = (
    workspaceId
      ? db
          .prepare('SELECT * FROM memory_entries WHERE scope = ? OR workspace_id = ? ORDER BY updated_at DESC')
          .all('global', workspaceId)
      : db.prepare('SELECT * FROM memory_entries ORDER BY updated_at DESC').all()
  ) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    scope: String(r.scope) as MemoryEntry['scope'],
    workspaceId: r.workspace_id ? String(r.workspace_id) : null,
    title: String(r.title),
    content: String(r.content),
    tags: String(r.tags || ''),
    updatedAt: String(r.updated_at),
  }));
}

export function upsertMemoryEntry(input: Partial<MemoryEntry> & { title: string; content: string }): MemoryEntry {
  const id = input.id?.trim() || uid('mem');
  const updatedAt = now();
  const scope = input.scope === 'workspace' ? 'workspace' : 'global';
  const workspaceId = scope === 'workspace' ? (input.workspaceId ?? null) : null;
  const tags = (input.tags || '').trim();
  db.prepare(`
    INSERT INTO memory_entries (id, scope, workspace_id, title, content, tags, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      scope = excluded.scope,
      workspace_id = excluded.workspace_id,
      title = excluded.title,
      content = excluded.content,
      tags = excluded.tags,
      updated_at = excluded.updated_at
  `).run(id, scope, workspaceId, input.title.trim(), input.content, tags, updatedAt);
  return { id, scope, workspaceId, title: input.title.trim(), content: input.content, tags, updatedAt };
}

export function deleteMemoryEntry(id: string): boolean {
  return db.prepare('DELETE FROM memory_entries WHERE id = ?').run(id).changes > 0;
}

// Settings
export function getAllSettings(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function setSettings(entries: Record<string, string>): Record<string, string> {
  const stmt = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  for (const [k, v] of Object.entries(entries)) {
    stmt.run(k, String(v));
  }
  return getAllSettings();
}

// Learning Suggestions (Auto-Memory & Auto-Skill)
function mapLearningRow(r: Record<string, unknown>): LearningSuggestion {
  return {
    id: String(r.id),
    sessionId: r.session_id ? String(r.session_id) : null,
    workspaceId: r.workspace_id ? String(r.workspace_id) : null,
    kind: (String(r.kind) === 'skill' ? 'skill' : 'memory') as LearningSuggestion['kind'],
    title: String(r.title),
    slug: String(r.slug || ''),
    description: String(r.description || ''),
    content: String(r.content),
    tags: String(r.tags || ''),
    status: String(r.status || 'pending') as LearningSuggestion['status'],
    createdAt: String(r.created_at),
  };
}

export function listLearningSuggestions(status?: LearningSuggestion['status']): LearningSuggestion[] {
  const rows = (
    status
      ? db.prepare('SELECT * FROM learning_suggestions WHERE status = ? ORDER BY created_at DESC LIMIT 60').all(status)
      : db.prepare('SELECT * FROM learning_suggestions ORDER BY created_at DESC LIMIT 60').all()
  ) as Record<string, unknown>[];
  return rows.map(mapLearningRow);
}

export function getLearningSuggestion(id: string): LearningSuggestion | null {
  const r = db.prepare('SELECT * FROM learning_suggestions WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return r ? mapLearningRow(r) : null;
}

export function addLearningSuggestion(input: {
  sessionId?: string | null;
  workspaceId?: string | null;
  kind: 'memory' | 'skill';
  title: string;
  slug?: string;
  description?: string;
  content: string;
  tags?: string;
  status?: LearningSuggestion['status'];
}): LearningSuggestion {
  const id = uid('lrn');
  const createdAt = now();
  const status = input.status || 'pending';
  db.prepare(`
    INSERT INTO learning_suggestions (id, session_id, workspace_id, kind, title, slug, description, content, tags, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.sessionId ?? null,
    input.workspaceId ?? null,
    input.kind,
    input.title.trim(),
    (input.slug || '').trim(),
    (input.description || '').trim(),
    input.content.trim(),
    (input.tags || '').trim(),
    status,
    createdAt
  );
  return {
    id,
    sessionId: input.sessionId ?? null,
    workspaceId: input.workspaceId ?? null,
    kind: input.kind,
    title: input.title.trim(),
    slug: (input.slug || '').trim(),
    description: (input.description || '').trim(),
    content: input.content.trim(),
    tags: (input.tags || '').trim(),
    status,
    createdAt,
  };
}

export function updateLearningSuggestionStatus(id: string, status: LearningSuggestion['status']): boolean {
  return db.prepare('UPDATE learning_suggestions SET status = ? WHERE id = ?').run(status, id).changes > 0;
}

export function deleteLearningSuggestion(id: string): boolean {
  return db.prepare('DELETE FROM learning_suggestions WHERE id = ?').run(id).changes > 0;
}

// Automations (Cron / Interval Scheduler)
function mapAutomationRow(r: Record<string, unknown>): AutomationJob {
  return {
    id: String(r.id),
    name: String(r.name),
    workspaceId: String(r.workspace_id),
    agentId: String(r.agent_id),
    prompt: String(r.prompt),
    scheduleKind: (String(r.schedule_kind) as ScheduleKind) || 'interval',
    scheduleExpr: String(r.schedule_expr || '60m'),
    channelId: r.channel_id ? String(r.channel_id) : null,
    enabled: Boolean(r.enabled),
    lastRunAt: r.last_run_at ? String(r.last_run_at) : null,
    lastStatus: (String(r.last_status || 'idle') as AutomationJob['lastStatus']),
    lastOutput: String(r.last_output || ''),
    nextRunAt: r.next_run_at ? String(r.next_run_at) : null,
    createdAt: String(r.created_at),
  };
}

export function listAutomations(): AutomationJob[] {
  const rows = db.prepare('SELECT * FROM automations ORDER BY created_at DESC').all() as Record<string, unknown>[];
  return rows.map(mapAutomationRow);
}

export function getAutomation(id: string): AutomationJob | null {
  const r = db.prepare('SELECT * FROM automations WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return r ? mapAutomationRow(r) : null;
}

export function upsertAutomation(
  input: Partial<AutomationJob> & { name: string; workspaceId: string; agentId: string; prompt: string }
): AutomationJob {
  const existing = input.id ? getAutomation(input.id) : null;
  const id = existing?.id || input.id?.trim() || uid('auto');
  const createdAt = existing?.createdAt || now();
  const next: AutomationJob = {
    id,
    name: input.name.trim(),
    workspaceId: input.workspaceId,
    agentId: input.agentId,
    prompt: input.prompt.trim(),
    scheduleKind: input.scheduleKind || existing?.scheduleKind || 'interval',
    scheduleExpr: (input.scheduleExpr || existing?.scheduleExpr || '60m').trim(),
    channelId: input.channelId !== undefined ? input.channelId : (existing?.channelId ?? null),
    enabled: input.enabled ?? existing?.enabled ?? true,
    lastRunAt: input.lastRunAt !== undefined ? input.lastRunAt : (existing?.lastRunAt ?? null),
    lastStatus: input.lastStatus || existing?.lastStatus || 'idle',
    lastOutput: input.lastOutput !== undefined ? input.lastOutput : (existing?.lastOutput || ''),
    nextRunAt: input.nextRunAt !== undefined ? input.nextRunAt : (existing?.nextRunAt ?? null),
    createdAt,
  };
  db.prepare(`
    INSERT INTO automations (id, name, workspace_id, agent_id, prompt, schedule_kind, schedule_expr, channel_id, enabled, last_run_at, last_status, last_output, next_run_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      workspace_id = excluded.workspace_id,
      agent_id = excluded.agent_id,
      prompt = excluded.prompt,
      schedule_kind = excluded.schedule_kind,
      schedule_expr = excluded.schedule_expr,
      channel_id = excluded.channel_id,
      enabled = excluded.enabled,
      last_run_at = excluded.last_run_at,
      last_status = excluded.last_status,
      last_output = excluded.last_output,
      next_run_at = excluded.next_run_at
  `).run(
    next.id,
    next.name,
    next.workspaceId,
    next.agentId,
    next.prompt,
    next.scheduleKind,
    next.scheduleExpr,
    next.channelId,
    next.enabled ? 1 : 0,
    next.lastRunAt,
    next.lastStatus,
    next.lastOutput,
    next.nextRunAt,
    next.createdAt
  );
  return next;
}

export function deleteAutomation(id: string): boolean {
  return db.prepare('DELETE FROM automations WHERE id = ?').run(id).changes > 0;
}

// Channels (Telegram / Discord / Slack / Webhook)
function mapChannelRow(r: Record<string, unknown>): ChannelConfig {
  return {
    id: String(r.id),
    name: String(r.name),
    kind: (String(r.kind) as ChannelKind) || 'webhook',
    webhookUrl: String(r.webhook_url || ''),
    botToken: String(r.bot_token || ''),
    chatId: String(r.chat_id || ''),
    workspaceId: String(r.workspace_id),
    agentId: String(r.agent_id),
    enabled: Boolean(r.enabled),
    inboundEnabled: Boolean(r.inbound_enabled),
    lastActivityAt: r.last_activity_at ? String(r.last_activity_at) : null,
    lastError: String(r.last_error || ''),
    createdAt: String(r.created_at),
  };
}

export function listChannels(): ChannelConfig[] {
  const rows = db.prepare('SELECT * FROM channels ORDER BY created_at DESC').all() as Record<string, unknown>[];
  return rows.map(mapChannelRow);
}

export function getChannel(id: string): ChannelConfig | null {
  const r = db.prepare('SELECT * FROM channels WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  return r ? mapChannelRow(r) : null;
}

export function upsertChannel(
  input: Partial<ChannelConfig> & { name: string; kind: ChannelKind; workspaceId: string; agentId: string }
): ChannelConfig {
  const existing = input.id ? getChannel(input.id) : null;
  const id = existing?.id || input.id?.trim() || uid('chn');
  const createdAt = existing?.createdAt || now();
  const next: ChannelConfig = {
    id,
    name: input.name.trim(),
    kind: input.kind,
    webhookUrl: input.webhookUrl !== undefined ? input.webhookUrl.trim() : (existing?.webhookUrl || ''),
    botToken: input.botToken !== undefined ? input.botToken.trim() : (existing?.botToken || ''),
    chatId: input.chatId !== undefined ? input.chatId.trim() : (existing?.chatId || ''),
    workspaceId: input.workspaceId,
    agentId: input.agentId,
    enabled: input.enabled ?? existing?.enabled ?? true,
    inboundEnabled: input.inboundEnabled ?? existing?.inboundEnabled ?? false,
    lastActivityAt: input.lastActivityAt !== undefined ? input.lastActivityAt : (existing?.lastActivityAt ?? null),
    lastError: input.lastError !== undefined ? input.lastError : (existing?.lastError || ''),
    createdAt,
  };
  db.prepare(`
    INSERT INTO channels (id, name, kind, webhook_url, bot_token, chat_id, workspace_id, agent_id, enabled, inbound_enabled, last_activity_at, last_error, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      kind = excluded.kind,
      webhook_url = excluded.webhook_url,
      bot_token = excluded.bot_token,
      chat_id = excluded.chat_id,
      workspace_id = excluded.workspace_id,
      agent_id = excluded.agent_id,
      enabled = excluded.enabled,
      inbound_enabled = excluded.inbound_enabled,
      last_activity_at = excluded.last_activity_at,
      last_error = excluded.last_error
  `).run(
    next.id,
    next.name,
    next.kind,
    next.webhookUrl,
    next.botToken,
    next.chatId,
    next.workspaceId,
    next.agentId,
    next.enabled ? 1 : 0,
    next.inboundEnabled ? 1 : 0,
    next.lastActivityAt,
    next.lastError,
    next.createdAt
  );
  return next;
}

export function deleteChannel(id: string): boolean {
  return db.prepare('DELETE FROM channels WHERE id = ?').run(id).changes > 0;
}
