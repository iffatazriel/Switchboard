import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import crossSpawn from 'cross-spawn';
import path from 'node:path';
import type { AgentConfig, AgentDetection } from '../types.js';

const execFileAsync = promisify(execFile);

async function resolveBinary(cmd: string): Promise<string | null> {
  if (!cmd.trim()) return null;
  try {
    const whichCmd =
      process.platform === 'win32'
        ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'where.exe')
        : 'which';
    const { stdout } = await execFileAsync(whichCmd, [cmd.trim()], { timeout: 2500 });
    let lines = stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (process.platform === 'win32') {
      // Skip Windows built-ins (e.g. Command Code's `cmd` would match System32\cmd.exe)
      const sysRoot = (process.env.SystemRoot || 'C:\\Windows').toLowerCase();
      lines = lines.filter((l) => !l.toLowerCase().startsWith(sysRoot));
    }
    // `where` also lists extensionless shell shims on Windows, which cannot be spawned
    const first =
      process.platform === 'win32' ? lines.find((l) => /\.(exe|cmd|bat|com)$/i.test(l)) || lines[0] : lines[0];
    return first || null;
  } catch {
    return null;
  }
}

async function readVersion(resolvedPath: string): Promise<string | null> {
  return new Promise((resolve) => {
    let out = '';
    let child: ReturnType<typeof crossSpawn>;
    try {
      child = crossSpawn(resolvedPath, ['--version'], { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      resolve(null);
      return;
    }
    const timer = setTimeout(() => child.kill(), 2500);
    child.stdout?.on('data', (d: Buffer) => (out += d.toString('utf8')));
    child.stderr?.on('data', (d: Buffer) => (out += d.toString('utf8')));
    child.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
    child.on('close', () => {
      clearTimeout(timer);
      const text = out.trim().split(/\r?\n/)[0];
      resolve(text ? text.slice(0, 80) : null);
    });
  });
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
