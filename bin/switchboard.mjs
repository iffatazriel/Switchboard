#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
let port = process.env.PORT || '4310';
let openBrowser = true;
let workspaceDir = process.cwd();

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '-h' || a === '--help') {
    console.log(`
Switchboard — Local-first multi-agent developer workbench

Usage:
  npx switchboard-dev [options]

Options:
  -p, --port <number>   Port to listen on (default: 4310)
  --cwd <path>          Workspace directory to open (default: current directory)
  --no-open             Do not automatically open the browser
  -v, --version         Print version
  -h, --help            Show this help
`);
    process.exit(0);
  }
  if (a === '-v' || a === '--version') {
    const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
    console.log(pkg.version);
    process.exit(0);
  }
  if ((a === '-p' || a === '--port') && args[i + 1]) {
    port = args[++i];
  } else if (a === '--cwd' && args[i + 1]) {
    workspaceDir = path.resolve(args[++i]);
  } else if (a === '--no-open') {
    openBrowser = false;
  }
}

process.env.PORT = String(port);
process.env.SWITCHBOARD_DATA_DIR = process.env.SWITCHBOARD_DATA_DIR || path.join(os.homedir(), '.switchboard');
process.env.SWITCHBOARD_DEFAULT_WORKSPACE = workspaceDir;
process.env.SWITCHBOARD_WEB_DIR = path.join(pkgRoot, 'dist', 'web');

const serverEntry = path.join(pkgRoot, 'dist', 'server', 'index.js');
if (!fs.existsSync(serverEntry)) {
  console.error('[switchboard] Build belum tersedia. Jalankan `pnpm build:pkg` terlebih dahulu.');
  process.exit(1);
}

console.log('');
console.log('  Switchboard — Every coding agent. One obsidian workbench.');
console.log(`  Workspace : ${workspaceDir}`);
console.log(`  App URL   : http://localhost:${port}/app`);
console.log(`  Landing   : http://localhost:${port}/`);
console.log('');

await import(pathToFileURL(serverEntry).href);

if (openBrowser) {
  const url = `http://localhost:${port}/app`;
  const winCmd =
    process.env.ComSpec || path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe');
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? winCmd : 'xdg-open';
  const cmdArgs = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    const child = spawn(cmd, cmdArgs, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => console.log(`  Open ${url} in your browser.`));
    child.unref();
  } catch {
    console.log(`  Open ${url} in your browser.`);
  }
}
