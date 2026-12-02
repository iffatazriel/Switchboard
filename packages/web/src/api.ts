import type {
  AgentConfig,
  McpServer,
  MemoryEntry,
  Message,
  PlanItem,
  Session,
  Skill,
  Workspace,
} from './types';

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `HTTP ${res.status}`);
  }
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
  saveAgent: (agent: Partial<AgentConfig> & { name: string; kind: AgentConfig['kind'] }) =>
    req<AgentConfig>('/api/agents', { method: 'POST', body: JSON.stringify(agent) }),
  deleteAgent: (id: string) => req<{ ok: boolean }>(`/api/agents/${id}`, { method: 'DELETE' }),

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
    body: { prompt: string; agentId?: string; includeDiff?: boolean; skillIds?: string[] }
  ) =>
    req<{ session: Session; userMessage: Message; agentMessage: Message }>(`/api/sessions/${sessionId}/run`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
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
  importMcpFromGithub: (url: string) =>
    req<{ imported: number; servers: McpServer[]; notes: string[] }>('/api/mcp/import-github', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
  deleteMcp: (id: string) => req<{ ok: boolean }>(`/api/mcp/${id}`, { method: 'DELETE' }),

  // Memory
  listMemory: (workspaceId?: string) =>
    req<MemoryEntry[]>(workspaceId ? `/api/memory?workspaceId=${encodeURIComponent(workspaceId)}` : '/api/memory'),
  saveMemory: (entry: Partial<MemoryEntry> & { title: string; content: string }) =>
    req<MemoryEntry>('/api/memory', { method: 'POST', body: JSON.stringify(entry) }),
  deleteMemory: (id: string) => req<{ ok: boolean }>(`/api/memory/${id}`, { method: 'DELETE' }),

  // Git & Files & Terminal
  gitStatus: (workspaceId: string) =>
    req<{ isRepo: boolean; branch: string; files: { path: string; status: string }[] }>(
      `/api/git/status?workspaceId=${encodeURIComponent(workspaceId)}`
    ),
  gitDiff: (workspaceId: string) =>
    req<{ diff: string }>(`/api/git/diff?workspaceId=${encodeURIComponent(workspaceId)}`),
  gitCommit: (workspaceId: string, message: string) =>
    req<{ ok: boolean; output: string }>('/api/git/commit', {
      method: 'POST',
      body: JSON.stringify({ workspaceId, message }),
    }),
  listFiles: (workspaceId: string) =>
    req<{ files: string[] }>(`/api/git/files?workspaceId=${encodeURIComponent(workspaceId)}`),
  readFile: (workspaceId: string, path: string) =>
    req<{ ok: boolean; content: string }>(
      `/api/git/file?workspaceId=${encodeURIComponent(workspaceId)}&path=${encodeURIComponent(path)}`
    ),
  execTerminal: (workspaceId: string, command: string) =>
    req<{ ok: boolean; output: string }>('/api/terminal/exec', {
      method: 'POST',
      body: JSON.stringify({ workspaceId, command }),
    }),
};
