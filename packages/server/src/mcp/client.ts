import crossSpawn from 'cross-spawn';
import type { McpServer } from '../types.js';

export interface McpToolDef {
  serverId: string;
  serverName: string;
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id?: number;
  result?: unknown;
  error?: { code?: number; message?: string };
}

async function runStdioRpc<T>(
  server: McpServer,
  cwd: string,
  method: 'tools/list' | 'tools/call',
  params: Record<string, unknown> = {},
  timeoutMs = 15000
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const child = crossSpawn(server.command, server.args, {
      cwd,
      env: { ...process.env, ...server.env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let buffer = '';
    let stderrBuf = '';
    let settled = false;

    const finish = (err: Error | null, value?: T) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve(value as T);
    };

    const timer = setTimeout(() => {
      finish(new Error(`Timeout (${timeoutMs / 1000}s) menunggu respons MCP ${server.name}${stderrBuf ? `: ${stderrBuf.slice(0, 200)}` : ''}`));
    }, timeoutMs);

    const send = (obj: Record<string, unknown>) => {
      if (child.stdin?.writable) {
        child.stdin?.write(JSON.stringify(obj) + '\n');
      }
    };

    child.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString('utf8');
    });

    child.on('error', (err) => finish(err));

    child.on('close', (code) => {
      if (!settled) {
        finish(new Error(`MCP ${server.name} berhenti (exit ${code ?? 0})${stderrBuf ? `: ${stderrBuf.slice(0, 240)}` : ''}`));
      }
    });

    child.stdout?.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('{')) continue;
        let msg: JsonRpcResponse;
        try {
          msg = JSON.parse(line) as JsonRpcResponse;
        } catch {
          continue;
        }
        if (msg.id === 1) {
          if (msg.error) {
            finish(new Error(msg.error.message || 'MCP initialize failed'));
            return;
          }
          // Send initialized notification + actual request
          send({ jsonrpc: '2.0', method: 'notifications/initialized' });
          send({ jsonrpc: '2.0', id: 2, method, params });
        } else if (msg.id === 2) {
          if (msg.error) {
            finish(new Error(msg.error.message || `MCP ${method} failed`));
          } else {
            finish(null, msg.result as T);
          }
        }
      }
    });

    // Kick off MCP handshake
    send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'agent-hub', version: '0.2.0' },
      },
    });
  });
}

async function runHttpRpc<T>(
  server: McpServer,
  method: 'tools/list' | 'tools/call',
  params: Record<string, unknown> = {},
  timeoutMs = 15000
): Promise<T> {
  const res = await fetch(server.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} dari MCP ${server.name}`);
  }
  const json = (await res.json()) as JsonRpcResponse;
  if (json.error) throw new Error(json.error.message || `MCP ${method} error`);
  return json.result as T;
}

export async function listMcpTools(server: McpServer, cwd: string): Promise<McpToolDef[]> {
  const result =
    server.transport === 'stdio'
      ? await runStdioRpc<{ tools?: { name: string; description?: string; inputSchema?: Record<string, unknown> }[] }>(
          server,
          cwd,
          'tools/list'
        )
      : await runHttpRpc<{ tools?: { name: string; description?: string; inputSchema?: Record<string, unknown> }[] }>(
          server,
          'tools/list'
        );

  const tools = Array.isArray(result?.tools) ? result.tools : [];
  return tools.map((t) => ({
    serverId: server.id,
    serverName: server.name,
    name: t.name,
    description: t.description || '',
    inputSchema: t.inputSchema || { type: 'object', properties: {} },
  }));
}

export async function callMcpTool(
  server: McpServer,
  cwd: string,
  toolName: string,
  args: Record<string, unknown>
): Promise<string> {
  const result =
    server.transport === 'stdio'
      ? await runStdioRpc<{ content?: { type?: string; text?: string }[] }>(
          server,
          cwd,
          'tools/call',
          { name: toolName, arguments: args }
        )
      : await runHttpRpc<{ content?: { type?: string; text?: string }[] }>(
          server,
          'tools/call',
          { name: toolName, arguments: args }
        );

  if (Array.isArray(result?.content)) {
    return result.content
      .map((c) => (typeof c.text === 'string' ? c.text : JSON.stringify(c)))
      .join('\n');
  }
  return JSON.stringify(result ?? {});
}
