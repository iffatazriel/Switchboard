import { spawn, type ChildProcess } from 'node:child_process';
import type { WebSocket } from 'ws';
import { getAllSettings } from './db.js';

// Spawns a real POSIX PTY shell via Python3's stdlib `pty` module (zero native C++ build dependency)
const PYTHON_PTY_SCRIPT = `
import os, pty, select, signal, struct, sys, fcntl, termios

shell = os.environ.get("SHELL") or "/bin/bash"
if not os.path.exists(shell):
    shell = "/bin/sh"

pid, fd = pty.fork()
if pid == 0:
    os.environ["TERM"] = "xterm-256color"
    os.execvp(shell, [shell, "-i"])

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
            # Custom resize escape: \\x1b]999;cols;rows\\x07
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

// Windows has no python `pty`: run the shell over pipes with a minimal line editor (local echo + backspace)
function attachPipeShell(ws: WebSocket, cwd: string, preferredShell: string): void {
  const shell = preferredShell && preferredShell !== 'auto' ? preferredShell : process.env.ComSpec || 'cmd.exe';
  const send = (text: string) => {
    if (ws.readyState === 1) ws.send(text.replace(/\r?\n/g, '\r\n'));
  };
  const child = spawn(shell, [], { cwd, env: process.env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  let line = '';

  child.stdout?.on('data', (chunk: Buffer) => send(chunk.toString('utf8')));
  child.stderr?.on('data', (chunk: Buffer) => send(chunk.toString('utf8')));
  child.on('error', (err) => {
    send(`\r\n[pty] Gagal membuka shell (${shell}): ${err.message}\r\n`);
    ws.close();
  });
  child.on('close', () => {
    send('\r\n[pty] Sesi shell berakhir.\r\n');
    ws.close();
  });

  const handleInput = (data: string) => {
    for (const ch of data) {
      if (ch === '\r' || ch === '\n') {
        send('\r\n');
        child.stdin?.write(`${line}\r\n`);
        line = '';
      } else if (ch === '\x7f' || ch === '\b') {
        if (line.length > 0) {
          line = line.slice(0, -1);
          send('\b \b');
        }
      } else if (ch === '\x03') {
        line = '';
        send('^C\r\n');
        child.stdin?.write('\r\n');
      } else if (ch >= ' ') {
        line += ch;
        send(ch);
      }
    }
  };

  ws.on('message', (raw) => {
    const str = raw.toString();
    try {
      const parsed = JSON.parse(str) as { type?: string; data?: string };
      if (parsed.type === 'resize') return;
      if (parsed.type === 'input' && typeof parsed.data === 'string') return handleInput(parsed.data);
    } catch {
      // raw fallback
    }
    handleInput(str);
  });
  ws.on('close', () => {
    try {
      child.kill();
    } catch {
      // ignore
    }
  });
}

export function attachPtyToWebSocket(ws: WebSocket, cwd: string): void {
  let child: ChildProcess;
  const preferredShell = (getAllSettings().defaultShell || '').trim();
  if (process.platform === 'win32') {
    attachPipeShell(ws, cwd, preferredShell);
    return;
  }
  const shellEnv = preferredShell && preferredShell !== 'auto' ? { SHELL: preferredShell } : {};
  try {
    child = spawn('python3', ['-u', '-c', PYTHON_PTY_SCRIPT], {
      cwd,
      env: { ...process.env, ...shellEnv, TERM: 'xterm-256color' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (err) {
    ws.send(`\r\n[pty] Gagal membuka PTY: ${err instanceof Error ? err.message : String(err)}\r\n`);
    ws.close();
    return;
  }

  child.on('error', (err) => {
    if (ws.readyState === 1) {
      ws.send(`\r\n[pty] Gagal membuka PTY (butuh python3): ${err.message}\r\n`);
      ws.close();
    }
  });
  child.stdout?.on('data', (chunk: Buffer) => {
    if (ws.readyState === 1) ws.send(chunk.toString('utf8'));
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    if (ws.readyState === 1) ws.send(chunk.toString('utf8'));
  });
  child.on('close', () => {
    if (ws.readyState === 1) {
      ws.send('\r\n[pty] Sesi shell berakhir.\r\n');
      ws.close();
    }
  });

  ws.on('message', (raw) => {
    const str = raw.toString();
    try {
      const parsed = JSON.parse(str) as { type?: string; data?: string; cols?: number; rows?: number };
      if (parsed.type === 'resize' && parsed.cols && parsed.rows) {
        child.stdin?.write(`\x1b]999;${parsed.cols};${parsed.rows}\x07`);
        return;
      }
      if (parsed.type === 'input' && typeof parsed.data === 'string') {
        child.stdin?.write(parsed.data);
        return;
      }
    } catch {
      // raw fallback
    }
    child.stdin?.write(str);
  });

  ws.on('close', () => {
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore
    }
  });
}
