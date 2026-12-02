import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { AgentConfig, AgentDetection } from '../types.js';

const execFileAsync = promisify(execFile);

async function resolveBinary(cmd: string): Promise<string | null> {
  if (!cmd.trim()) return null;
  try {
    const whichCmd = process.platform === 'win32' ? 'where' : 'which';
    const { stdout } = await execFileAsync(whichCmd, [cmd.trim()], { timeout: 2500 });
    const first = stdout.split(/\r?\n/).find((l) => l.trim().length > 0);
    return first ? first.trim() : null;
  } catch {
    return null;
  }
}

async function readVersion(resolvedPath: string): Promise<string | null> {
  try {
    const { stdout, stderr } = await execFileAsync(resolvedPath, ['--version'], { timeout: 2500 });
    const text = (stdout || stderr || '').trim().split(/\r?\n/)[0];
    return text ? text.slice(0, 80) : null;
  } catch {
    return null;
  }
}

export async function detectAgent(agent: AgentConfig): Promise<AgentDetection> {
  if (agent.kind === 'api') {
    const isLocalOllama = agent.baseUrl.includes('127.0.0.1') || agent.baseUrl.includes('localhost');
    const configured = Boolean(agent.baseUrl && (isLocalOllama || agent.apiKey));
    return {
      agentId: agent.id,
      installed: configured,
      resolvedPath: agent.baseUrl || null,
      version: agent.model || null,
    };
  }

  const resolvedPath = await resolveBinary(agent.command);
  if (!resolvedPath) {
    return {
      agentId: agent.id,
      installed: false,
      resolvedPath: null,
      version: null,
    };
  }

  const version = await readVersion(resolvedPath);
  return {
    agentId: agent.id,
    installed: true,
    resolvedPath,
    version,
  };
}

export async function detectAllAgents(agents: AgentConfig[]): Promise<Record<string, AgentDetection>> {
  const results = await Promise.all(agents.map((a) => detectAgent(a)));
  const map: Record<string, AgentDetection> = {};
  for (const r of results) map[r.agentId] = r;
  return map;
}
