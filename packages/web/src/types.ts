export type AgentKind = 'cli' | 'acp' | 'api';
export type PermissionMode = 'ask' | 'auto-edit' | 'full-auto';
export type ReasoningEffort = 'low' | 'medium' | 'high' | 'max';

export interface AgentCapabilities {
  readFiles: boolean;
  editFiles: boolean;
  runShell: boolean;
  webFetch: boolean;
  mcpTools: boolean;
  vision: boolean;
}

export const DEFAULT_CAPABILITIES: AgentCapabilities = {
  readFiles: true,
  editFiles: true,
  runShell: true,
  webFetch: true,
  mcpTools: true,
  vision: true,
};

export interface ImageAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface ModelOption {
  id: string;
  name: string;
  provider?: string;
  contextLength?: number;
}

export interface Workspace {
  id: string;
  name: string;
  path: string;
  createdAt: string;
}

export interface AgentDetection {
  agentId: string;
  installed: boolean;
  resolvedPath: string | null;
  version: string | null;
}

export interface AgentConfig {
  id: string;
  name: string;
  logo: string;
  kind: AgentKind;
  command: string;
  args: string[];
  promptFlag: string;
  baseUrl: string;
  apiKey: string;
  hasApiKey?: boolean;
  model: string;
  env: Record<string, string>;
  capabilities: AgentCapabilities;
  enabled: boolean;
  isBuiltin: boolean;
  detection?: AgentDetection;
}

export interface Session {
  id: string;
  workspaceId: string;
  title: string;
  branch: string;
  agentId: string;
  modelOverride: string;
  reasoningEffort: ReasoningEffort;
  worktreePath: string;
  permissionMode: PermissionMode;
  activeMcpIds: string[];
  activeSkillIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ToolStep {
  id: string;
  kind: 'read' | 'edit' | 'search' | 'run' | 'mcp' | 'context';
  label: string;
  target: string;
  meta?: string;
  output?: string;
}

export interface Message {
  id: string;
  sessionId: string;
  role: 'user' | 'agent' | 'handoff';
  agentId: string | null;
  fromAgentId?: string | null;
  content: string;
  steps: ToolStep[];
  cliLog: string;
  attachments?: ImageAttachment[];
  createdAt: string;
}

export interface PlanItem {
  id: string;
  sessionId: string;
  text: string;
  done: boolean;
  sortOrder: number;
}

export interface Skill {
  id: string;
  slug: string;
  name: string;
  description: string;
  content: string;
  sourceRepo: string;
  enabled: boolean;
  createdAt: string;
}

export interface McpServer {
  id: string;
  name: string;
  transport: 'stdio' | 'sse';
  command: string;
  args: string[];
  url: string;
  env: Record<string, string>;
  sourceRepo: string;
  enabled: boolean;
  createdAt: string;
}

export interface MemoryEntry {
  id: string;
  scope: 'global' | 'workspace';
  workspaceId: string | null;
  title: string;
  content: string;
  tags: string;
  updatedAt: string;
}

export interface LearningSuggestion {
  id: string;
  sessionId: string | null;
  workspaceId: string | null;
  kind: 'memory' | 'skill';
  title: string;
  slug: string;
  description: string;
  content: string;
  tags: string;
  status: 'pending' | 'accepted' | 'dismissed';
  createdAt: string;
}

export interface LearningSettings {
  autoMemoryEnabled: boolean;
  autoSkillEnabled: boolean;
  autoSaveLearnings: boolean;
}

export type ScheduleKind = 'interval' | 'daily' | 'cron';

export interface AutomationJob {
  id: string;
  name: string;
  workspaceId: string;
  agentId: string;
  prompt: string;
  scheduleKind: ScheduleKind;
  scheduleExpr: string;
  channelId: string | null;
  enabled: boolean;
  lastRunAt: string | null;
  lastStatus: 'idle' | 'running' | 'ok' | 'error';
  lastOutput: string;
  nextRunAt: string | null;
  createdAt: string;
}

export type ChannelKind = 'telegram' | 'discord' | 'slack' | 'webhook';

export interface ChannelConfig {
  id: string;
  name: string;
  kind: ChannelKind;
  webhookUrl: string;
  botToken: string;
  hasBotToken?: boolean;
  chatId: string;
  workspaceId: string;
  agentId: string;
  enabled: boolean;
  inboundEnabled: boolean;
  lastActivityAt: string | null;
  lastError: string;
  createdAt: string;
}

export interface SystemInfo {
  app: string;
  version: string;
  nodeVersion: string;
  platform: string;
  port: number;
  dataDir: string;
  dbPath: string;
  dbSizeBytes: number;
  uptimeSec: number;
  counts: {
    workspaces: number;
    sessions: number;
    agents: number;
    skills: number;
    mcpServers: number;
    memories: number;
    automations: number;
    channels: number;
    pendingLearnings: number;
  };
}

export type ActiveSection = 'session' | 'customize' | 'skills' | 'mcp' | 'memory' | 'automations' | 'channels' | 'settings';

export type GithubAuthSource = 'token' | 'oauth' | 'gh-cli' | 'env' | null;

export interface GithubUser {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GithubStatus {
  connected: boolean;
  source: GithubAuthSource;
  user: GithubUser | null;
  scopes: string;
  ghCliAvailable: boolean;
  deviceFlowReady: boolean;
  reposDir: string;
  error?: string;
}

export interface GithubRepo {
  fullName: string;
  name: string;
  owner: string;
  private: boolean;
  description: string;
  defaultBranch: string;
  htmlUrl: string;
  cloneUrl: string;
  updatedAt: string;
  language: string;
}

export interface GithubPull {
  number: number;
  title: string;
  htmlUrl: string;
  state: string;
  draft: boolean;
  head: string;
  base: string;
  author: string;
  updatedAt: string;
}

export interface GithubRepoInfo {
  linked: boolean;
  fullName?: string;
  htmlUrl?: string;
  branch?: string;
  defaultBranch?: string;
  dirty?: boolean;
  ahead?: number;
  pulls: GithubPull[];
  currentPull?: GithubPull | null;
  error?: string;
}

export interface GithubPrResult {
  ok: boolean;
  url?: string;
  number?: number;
  branch?: string;
  created?: boolean;
  log: string;
  error?: string;
}
