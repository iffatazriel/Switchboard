import type {
  AgentConfig,
  AutomationJob,
  ChannelConfig,
  GithubPrResult,
  GithubRepo,
  GithubRepoInfo,
  GithubStatus,
  GithubUser,
  ImageAttachment,
  LearningSettings,
  LearningSuggestion,
  McpServer,
  MemoryEntry,
  Message,
  ModelOption,
  PlanItem,
  Session,
  Skill,
  SystemInfo,
  Workspace,
} from './types';

let tokenPromise: Promise<string> | null = null;
let cachedToken = '';

export function hasAuthToken(): boolean {
  return Boolean(cachedToken);
}

export function wsUrl(pathWithQuery: string): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const sep = pathWithQuery.includes('?') ? '&' : '?';
  return `${proto}//${window.location.host}${pathWithQuery}${sep}token=${encodeURIComponent(cachedToken)}`;
}

// Local daemon token; required on every API call and WebSocket
export function getAuthToken(): Promise<string> {
  if (!tokenPromise) {
    tokenPromise = fetch('/api/auth/session', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`auth ${r.status}`))))
      .then((d: { token: string }) => (cachedToken = d.token))
      .catch((err) => {
        tokenPromise = null;
        throw err;
      });
  }
  return tokenPromise;
}

async function authedFetch(url: string, init?: RequestInit): Promise<Response> {
  const token = await getAuthToken();
  return fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'X-Switchboard-Token': token, ...(init?.headers || {}) },
  });
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await authedFetch(url, init);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

// Like req() but returns the JSON body even for 4xx so callers can show `error`
async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await authedFetch(url, init);
  return res.json() as Promise<T>;
}

export const api = {
  health: () => req<{ ok: boolean; port: number }>('/api/health'),

  // Workspaces
  listWorkspaces: () => req<Workspace[]>('/api/workspaces'),
  addWorkspace: (path: string, name?: string) =>
    req<Workspace>('/api/workspaces', { method: 'POST', body: JSON.stringify({ path, name }) }),

  // Agents
  listAgents: () => req<AgentConfig[]>('/api/agents'),
  killTerminal: (termId: string) =>
    req<{ ok: boolean }>(`/api/terminals/${encodeURIComponent(termId)}`, { method: 'DELETE' }),
  saveAgent: (agent: Partial<AgentConfig> & { name: string; kind: AgentConfig['kind'] }) =>
    req<AgentConfig>('/api/agents', { method: 'POST', body: JSON.stringify(agent) }),
  deleteAgent: (id: string) => req<{ ok: boolean }>(`/api/agents/${id}`, { method: 'DELETE' }),
  fetchAgentModels: (id: string) =>
    req<{ models: ModelOption[]; source: string; error?: string }>(`/api/agents/${id}/models`),

  // Sessions
  listSessions: (workspaceId?: string) =>
    req<Session[]>(workspaceId ? `/api/sessions?workspaceId=${encodeURIComponent(workspaceId)}` : '/api/sessions'),
  createSession: (workspaceId: string, agentId?: string, title?: string) =>
    req<Session>('/api/sessions', { method: 'POST', body: JSON.stringify({ workspaceId, agentId, title }) }),
  updateSession: (id: string, patch: Partial<Session>) =>
    req<Session>(`/api/sessions/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  deleteSession: (id: string) => req<{ ok: boolean }>(`/api/sessions/${id}`, { method: 'DELETE' }),

  // Messages & Run
  listMessages: (sessionId: string) => req<Message[]>(`/api/sessions/${sessionId}/messages`),
  runPrompt: (
    sessionId: string,
    body: {
      prompt: string;
      agentId?: string;
      includeDiff?: boolean;
      skillIds?: string[];
      attachments?: ImageAttachment[];
    }
  ) =>
    req<{ session: Session; userMessage: Message; agentMessage: Message }>(`/api/sessions/${sessionId}/run`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  stopSession: (sessionId: string) =>
    req<{ ok: boolean }>(`/api/sessions/${sessionId}/stop`, { method: 'POST' }),
  createWorktree: (sessionId: string, branch?: string) =>
    req<{ session: Session; worktreePath: string; branch: string; message: string }>(
      `/api/sessions/${sessionId}/worktree`,
      { method: 'POST', body: JSON.stringify({ branch }) }
    ),
  handoff: (sessionId: string, toAgentId: string, note?: string) =>
    req<{ session: Session; message: Message }>(`/api/sessions/${sessionId}/handoff`, {
      method: 'POST',
      body: JSON.stringify({ toAgentId, note }),
    }),

  // Plan
  listPlan: (sessionId: string) => req<PlanItem[]>(`/api/sessions/${sessionId}/plan`),
  addPlan: (sessionId: string, text: string) =>
    req<PlanItem>(`/api/sessions/${sessionId}/plan`, { method: 'POST', body: JSON.stringify({ text }) }),
  togglePlan: (itemId: string, done: boolean) =>
    req<{ ok: boolean }>(`/api/plan/${itemId}`, { method: 'PATCH', body: JSON.stringify({ done }) }),
  deletePlan: (itemId: string) => req<{ ok: boolean }>(`/api/plan/${itemId}`, { method: 'DELETE' }),

  // Skills
  listSkills: () => req<Skill[]>('/api/skills'),
  saveSkill: (skill: Partial<Skill> & { slug: string; name: string; content: string }) =>
    req<Skill>('/api/skills', { method: 'POST', body: JSON.stringify(skill) }),
  importSkillsFromGithub: (url: string) =>
    req<{ imported: number; skills: Skill[] }>('/api/skills/import-github', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
  deleteSkill: (id: string) => req<{ ok: boolean }>(`/api/skills/${id}`, { method: 'DELETE' }),

  // MCP
  listMcp: () => req<McpServer[]>('/api/mcp'),
  saveMcp: (mcp: Partial<McpServer> & { name: string; transport: 'stdio' | 'sse' }) =>
    req<McpServer>('/api/mcp', { method: 'POST', body: JSON.stringify(mcp) }),
  testMcp: (id: string) =>
    req<{ ok: boolean; count: number; tools: { name: string; description: string }[]; error?: string }>(
      `/api/mcp/${id}/test`,
      { method: 'POST' }
    ),
  importMcpFromGithub: (url: string) =>
    req<{ imported: number; servers: McpServer[]; notes: string[] }>('/api/mcp/import-github', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
  deleteMcp: (id: string) => req<{ ok: boolean }>(`/api/mcp/${id}`, { method: 'DELETE' }),

  // Human-in-the-loop tool approvals
  resolveApproval: (approvalId: string, approved: boolean) =>
    req<{ ok: boolean }>(`/api/approvals/${approvalId}`, {
      method: 'POST',
      body: JSON.stringify({ approved }),
    }),

  // Memory
  listMemory: (workspaceId?: string) =>
    req<MemoryEntry[]>(workspaceId ? `/api/memory?workspaceId=${encodeURIComponent(workspaceId)}` : '/api/memory'),
  saveMemory: (entry: Partial<MemoryEntry> & { title: string; content: string }) =>
    req<MemoryEntry>('/api/memory', { method: 'POST', body: JSON.stringify(entry) }),
  deleteMemory: (id: string) => req<{ ok: boolean }>(`/api/memory/${id}`, { method: 'DELETE' }),

  // Git & Files & Terminal (supports session worktree isolation)
  gitStatus: (workspaceId: string, sessionId?: string | null) =>
    req<{ isRepo: boolean; branch: string; files: { path: string; status: string }[] }>(
      `/api/git/status?workspaceId=${encodeURIComponent(workspaceId)}${sessionId ? `&sessionId=${encodeURIComponent(sessionId)}` : ''}`
    ),
  gitDiff: (workspaceId: string, sessionId?: string | null) =>
    req<{ diff: string }>(
      `/api/git/diff?workspaceId=${encodeURIComponent(workspaceId)}${sessionId ? `&sessionId=${encodeURIComponent(sessionId)}` : ''}`
    ),
  gitCommit: (workspaceId: string, message: string, sessionId?: string | null) =>
    req<{ ok: boolean; output: string }>('/api/git/commit', {
      method: 'POST',
      body: JSON.stringify({ workspaceId, sessionId: sessionId || undefined, message }),
    }),
  listFiles: (workspaceId: string, sessionId?: string | null) =>
    req<{ files: string[] }>(
      `/api/git/files?workspaceId=${encodeURIComponent(workspaceId)}${sessionId ? `&sessionId=${encodeURIComponent(sessionId)}` : ''}`
    ),
  readFile: (workspaceId: string, path: string, sessionId?: string | null) =>
    req<{ ok: boolean; content: string }>(
      `/api/git/file?workspaceId=${encodeURIComponent(workspaceId)}&path=${encodeURIComponent(path)}${sessionId ? `&sessionId=${encodeURIComponent(sessionId)}` : ''}`
    ),
  execTerminal: (workspaceId: string, command: string, sessionId?: string | null) =>
    req<{ ok: boolean; output: string }>('/api/terminal/exec', {
      method: 'POST',
      body: JSON.stringify({ workspaceId, sessionId: sessionId || undefined, command }),
    }),

  // Auto-Memory & Auto-Skill Learning Loop
  getLearningSettings: () => req<LearningSettings>('/api/learning/settings'),
  saveLearningSettings: (patch: Partial<LearningSettings>) =>
    req<LearningSettings>('/api/learning/settings', { method: 'POST', body: JSON.stringify(patch) }),
  listLearningSuggestions: (status?: 'pending' | 'accepted' | 'dismissed') =>
    req<LearningSuggestion[]>(
      status ? `/api/learning/suggestions?status=${encodeURIComponent(status)}` : '/api/learning/suggestions'
    ),
  extractSessionLearnings: (sessionId: string) =>
    req<{ created: LearningSuggestion[] }>(`/api/sessions/${sessionId}/learn`, { method: 'POST' }),
  acceptLearningSuggestion: (id: string) =>
    req<{ ok: boolean; memory?: MemoryEntry; skill?: Skill }>(`/api/learning/suggestions/${id}/accept`, {
      method: 'POST',
    }),
  dismissLearningSuggestion: (id: string) =>
    req<{ ok: boolean }>(`/api/learning/suggestions/${id}/dismiss`, { method: 'POST' }),

  // Automations
  listAutomations: () => req<AutomationJob[]>('/api/automations'),
  saveAutomation: (job: Partial<AutomationJob> & { name: string; prompt: string }) =>
    req<AutomationJob>('/api/automations', { method: 'POST', body: JSON.stringify(job) }),
  runAutomationNow: (id: string) =>
    req<{ ok: boolean; job?: AutomationJob; output?: string; delivered?: boolean; error?: string }>(
      `/api/automations/${id}/run`,
      { method: 'POST' }
    ),
  deleteAutomation: (id: string) => req<{ ok: boolean }>(`/api/automations/${id}`, { method: 'DELETE' }),

  // Channels
  listChannels: () => req<ChannelConfig[]>('/api/channels'),
  saveChannel: (ch: Partial<ChannelConfig> & { name: string; kind: ChannelConfig['kind'] }) =>
    req<ChannelConfig>('/api/channels', { method: 'POST', body: JSON.stringify(ch) }),
  testChannel: (id: string) =>
    req<{ ok: boolean; error?: string }>(`/api/channels/${id}/test`, { method: 'POST' }),
  deleteChannel: (id: string) => req<{ ok: boolean }>(`/api/channels/${id}`, { method: 'DELETE' }),

  // Settings & System
  getSettings: () => req<Record<string, string>>('/api/settings'),
  saveSettings: (patch: Record<string, string>) =>
    req<Record<string, string>>('/api/settings', { method: 'POST', body: JSON.stringify(patch) }),
  getSystemInfo: () => req<SystemInfo>('/api/system/info'),
  exportSystemBackup: () => req<Record<string, unknown>>('/api/system/export'),

  githubStatus: () => req<GithubStatus>('/api/github/status'),
  githubConnectToken: (token: string) =>
    reqJson<{ ok: boolean; user?: GithubUser; error?: string }>('/api/github/token', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  githubUseGhCli: () => req<GithubStatus>('/api/github/gh-cli', { method: 'POST', body: '{}' }),
  githubDisconnect: () => req<{ ok: boolean }>('/api/github/disconnect', { method: 'POST', body: '{}' }),
  githubDeviceStart: () =>
    reqJson<{
      ok: boolean;
      deviceCode?: string;
      userCode?: string;
      verificationUri?: string;
      interval?: number;
      expiresIn?: number;
      error?: string;
    }>('/api/github/device/start', { method: 'POST', body: '{}' }),
  githubDevicePoll: (deviceCode: string) =>
    req<{ status: 'pending' | 'slow_down' | 'ok' | 'error'; user?: GithubUser; error?: string }>(
      '/api/github/device/poll',
      { method: 'POST', body: JSON.stringify({ deviceCode }) }
    ),
  githubRepos: (q = '') =>
    req<{ repos: GithubRepo[]; error?: string }>(`/api/github/repos?q=${encodeURIComponent(q)}`),
  githubClone: (fullName: string) =>
    reqJson<{ ok: boolean; path?: string; output: string; workspace?: Workspace; alreadyExisted?: boolean }>(
      '/api/github/clone',
      { method: 'POST', body: JSON.stringify({ fullName }) }
    ),
  githubRepoInfo: (workspaceId: string, sessionId?: string) =>
    req<GithubRepoInfo>(
      `/api/github/repo?workspaceId=${encodeURIComponent(workspaceId)}${sessionId ? `&sessionId=${encodeURIComponent(sessionId)}` : ''}`
    ),
  githubCreatePr: (input: {
    workspaceId: string;
    sessionId?: string;
    title: string;
    body?: string;
    base?: string;
    draft?: boolean;
  }) => reqJson<GithubPrResult>('/api/github/pr', { method: 'POST', body: JSON.stringify(input) }),
};
