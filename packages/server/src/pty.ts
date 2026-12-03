import { spawn } from 'node:child_process';
import fs from 'node:fs';
import crossSpawn from 'cross-spawn';
import type { WebSocket } from 'ws';
import { getAllSettings } from './db.js';

// Fallback PTY for POSIX when node-pty is unavailable: Python's stdlib `pty`
const PYTHON_PTY_SCRIPT = `
import json, os, pty, select, signal, struct, sys, fcntl, termios

argv = json.loads(os.environ.get("SB_PTY_ARGV") or "[]")
if not argv:
    shell = os.environ.get("SHELL") or "/bin/bash"
    if not os.path.exists(shell):
        shell = "/bin/sh"
    argv = [shell, "-i"]

pid, fd = pty.fork()
if pid == 0:
    os.environ["TERM"] = "xterm-256color"
    os.execvp(argv[0], argv)

stdin_fd = sys.stdin.fileno()
stdout_fd = sys.stdout.fileno()

try:
    while True:
        r, _, _ = select.select([fd, stdin_fd], [], [], 0.1)
        if fd in r:
            try:
                data = os.read(fd, 4096)
                if not data:
                    break
                os.write(stdout_fd, data)
            except OSError:
                break
        if stdin_fd in r:
            data = os.read(stdin_fd, 4096)
            if not data:
                break
            if data.startswith(b"\\x1b]999;") and data.endswith(b"\\x07"):
                try:
                    parts = data[6:-1].decode().split(";")
                    cols, rows = int(parts[0]), int(parts[1])
                    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))
                except Exception:
                    pass
            else:
                os.write(fd, data)
finally:
    try:
        os.kill(pid, signal.SIGTERM)
    except Exception:
        pass
`;

interface PtyHandle {
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(): void;
}

interface SpawnSpec {
  file: string;
  args: string[];
  cwd: string;
  env: Record<string, string | undefined>;
  cols: number;
  rows: number;
  onData: (data: string) => void;
  onExit: (code: number | null) => void;
}

type NodePtyModule = {
  spawn: (
    file: string,
    args: string[],
    opts: { name: string; cols: number; rows: number; cwd: string; env: Record<string, string> }
  ) => {
    onData: (cb: (d: string) => void) => void;
    onExit: (cb: (e: { exitCode: number }) => void) => void;
    write: (d: string) => void;
    resize: (c: number, r: number) => void;
    kill: () => void;
  };
};

let nodePtyPromise: Promise<NodePtyModule | null> | null = null;
function loadNodePty(): Promise<NodePtyModule | null> {
  if (!nodePtyPromise) {
    const modName = '@lydell/node-pty';
    nodePtyPromise = import(modName)
      .then((m) => (m.default || m) as NodePtyModule)
      .catch(() => null);
  }
  return nodePtyPromise;
}

export async function ptyBackend(): Promise<'native' | 'fallback'> {
  return (await loadNodePty()) ? 'native' : 'fallback';
}

function defaultShell(): { file: string; args: string[] } {
  const preferred = (getAllSettings().defaultShell || '').trim();
  if (preferred && preferred !== 'auto') return { file: preferred, args: [] };
  if (process.platform === 'win32') {
    const root = process.env.SystemRoot || 'C:\\Windows';
    const ps = `${root}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`;
    if (fs.existsSync(ps)) return { file: ps, args: ['-NoLogo'] };
    return { file: process.env.ComSpec || 'cmd.exe', args: [] };
  }
  const sh = process.env.SHELL && fs.existsSync(process.env.SHELL) ? process.env.SHELL : '/bin/bash';
  return { file: sh, args: ['-l'] };
}

function cleanEnv(env: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env)) if (typeof v === 'string') out[k] = v;
  return out;
}

async function spawnPty(spec: SpawnSpec): Promise<PtyHandle> {
  const env = { ...spec.env, TERM: 'xterm-256color', COLORTERM: 'truecolor' };
  const nodePty = await loadNodePty();
  if (nodePty) {
    // node-pty needs a real executable on Windows; .cmd shims run through cmd.exe
    let file = spec.file;
    let args = spec.args;
    if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(file)) {
      args = ['/d', '/c', file, ...args];
      file = process.env.ComSpec || 'cmd.exe';
    }
    const p = nodePty.spawn(file, args, {
      name: 'xterm-256color',
      cols: spec.cols,
      rows: spec.rows,
      cwd: spec.cwd,
      env: cleanEnv(env),
    });
    p.onData(spec.onData);
    p.onExit((e) => spec.onExit(e.exitCode));
    return {
      write: (d) => p.write(d),
      resize: (c, r) => {
        try {
          p.resize(c, r);
        } catch {
          // pty already gone
        }
      },
      kill: () => {
        try {
          p.kill();
        } catch {
          // already exited
        }
      },
    };
  }

  if (process.platform === 'win32') return spawnPipeShell(spec, env);

  const child = spawn('python3', ['-u', '-c', PYTHON_PTY_SCRIPT], {
    cwd: spec.cwd,
    env: { ...env, SB_PTY_ARGV: JSON.stringify([spec.file, ...spec.args]) },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  child.stdout?.on('data', (c: Buffer) => spec.onData(c.toString('utf8')));
  child.stderr?.on('data', (c: Buffer) => spec.onData(c.toString('utf8')));
  child.on('error', (err) => {
    spec.onData(`\r\n[pty] Gagal membuka terminal (butuh python3): ${err.message}\r\n`);
    spec.onExit(1);
  });
  child.on('close', (code) => spec.onExit(code));
  return {
    write: (d) => child.stdin?.write(d),
    resize: (c, r) => child.stdin?.write(`\x1b]999;${c};${r}\x07`),
    kill: () => child.kill('SIGTERM'),
  };
}

// Last resort on Windows without node-pty: pipes + a minimal line editor (local echo, backspace)
function spawnPipeShell(spec: SpawnSpec, env: Record<string, string | undefined>): PtyHandle {
  const out = (t: string) => spec.onData(t.replace(/\r?\n/g, '\r\n'));
  const child = crossSpawn(spec.file, spec.args, { cwd: spec.cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let line = '';
  child.stdout?.on('data', (c: Buffer) => out(c.toString('utf8')));
  child.stderr?.on('data', (c: Buffer) => out(c.toString('utf8')));
  child.on('error', (err) => {
    out(`\r\n[pty] Gagal membuka ${spec.file}: ${err.message}\r\n`);
    spec.onExit(1);
  });
  child.on('close', (code) => spec.onExit(code));
  return {
    write: (data) => {
      for (const ch of data) {
        if (ch === '\r' || ch === '\n') {
          out('\r\n');
          child.stdin?.write(`${line}\r\n`);
          line = '';
        } else if (ch === '\x7f' || ch === '\b') {
          if (line) {
            line = line.slice(0, -1);
            out('\b \b');
          }
        } else if (ch === '\x03') {
          line = '';
          out('^C\r\n');
          child.stdin?.write('\r\n');
        } else if (ch >= ' ') {
          line += ch;
          out(ch);
        }
      }
    },
    resize: () => {},
    kill: () => child.kill(),
  };
}

// Terminals outlive their WebSocket so switching tabs/sessions or reloading keeps them running
const MAX_BUFFER = 256 * 1024;
const IDLE_KILL_MS = 30 * 60 * 1000;

interface TermSession {
  id: string;
  handle: PtyHandle | null;
  buffer: string;
  sockets: Set<WebSocket>;
  exited: boolean;
  cols: number;
  rows: number;
  idleTimer: NodeJS.Timeout | null;
}

const terminals = new Map<string, TermSession>();

function broadcast(term: TermSession, data: string) {
  term.buffer = (term.buffer + data).slice(-MAX_BUFFER);
  for (const ws of term.sockets) if (ws.readyState === 1) ws.send(data);
}

function destroy(term: TermSession) {
  if (term.idleTimer) clearTimeout(term.idleTimer);
  term.handle?.kill();
  terminals.delete(term.id);
}

export interface AttachOptions {
  termId: string;
  cwd: string;
  command?: { file: string; args: string[]; env?: Record<string, string> };
  cols?: number;
  rows?: number;
}

export function attachPtyToWebSocket(ws: WebSocket, opts: AttachOptions): void {
  let term = terminals.get(opts.termId);
  if (term?.exited) {
    destroy(term);
    term = undefined;
  }

  if (!term) {
    const created: TermSession = {
      id: opts.termId,
      handle: null,
      buffer: '',
      sockets: new Set(),
      exited: false,
      cols: opts.cols || 100,
      rows: opts.rows || 30,
      idleTimer: null,
    };
    term = created;
    terminals.set(created.id, created);
    const cmd = opts.command || defaultShell();
    spawnPty({
      file: cmd.file,
      args: cmd.args,
      cwd: opts.cwd,
      env: { ...process.env, ...(opts.command?.env || {}) },
      cols: created.cols,
      rows: created.rows,
      onData: (d) => broadcast(created, d),
      onExit: (code) => {
        if (created.exited) return;
        created.exited = true;
        broadcast(created, `\r\n\x1b[2m[proses selesai${code !== null ? ` · exit ${code}` : ''}]\x1b[0m\r\n`);
        for (const s of created.sockets) s.send(JSON.stringify({ type: 'exit', code }));
      },
    })
      .then((h) => {
        created.handle = h;
        if (created.exited) h.kill();
      })
      .catch((err) => {
        created.exited = true;
        broadcast(created, `\r\n[pty] Gagal menjalankan ${cmd.file}: ${err instanceof Error ? err.message : String(err)}\r\n`);
      });
  } else if (term.buffer) {
    ws.send(term.buffer);
  }

  const session = term;
  if (session.idleTimer) {
    clearTimeout(session.idleTimer);
    session.idleTimer = null;
  }
  session.sockets.add(ws);

  ws.on('message', (raw) => {
    const str = raw.toString();
    let msg: { type?: string; data?: string; cols?: number; rows?: number } | null = null;
    try {
      msg = JSON.parse(str);
    } catch {
      msg = null;
    }
    if (msg?.type === 'resize' && msg.cols && msg.rows) {
      session.cols = msg.cols;
      session.rows = msg.rows;
      session.handle?.resize(msg.cols, msg.rows);
    } else if (msg?.type === 'input' && typeof msg.data === 'string') {
      session.handle?.write(msg.data);
    } else if (msg?.type === 'kill') {
      destroy(session);
      for (const s of session.sockets) s.close();
    } else if (!msg) {
      session.handle?.write(str);
    }
  });

  ws.on('close', () => {
    session.sockets.delete(ws);
    if (session.sockets.size === 0 && terminals.has(session.id)) {
      session.idleTimer = setTimeout(() => destroy(session), IDLE_KILL_MS);
    }
  });
}

export function killTerminal(id: string): boolean {
  const term = terminals.get(id);
  if (!term) return false;
  destroy(term);
  for (const s of term.sockets) s.close();
  return true;
}

export function killAllTerminals(): void {
  for (const term of terminals.values()) destroy(term);
}
