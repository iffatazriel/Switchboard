import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout;
}

export async function getCurrentBranch(cwd: string): Promise<string> {
  try {
    const out = await runGit(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
    return out.trim() || 'main';
  } catch {
    return 'no-git';
  }
}

export interface GitFileStatus {
  path: string;
  status: string;
}

export async function getGitStatus(cwd: string): Promise<{ isRepo: boolean; branch: string; files: GitFileStatus[] }> {
  try {
    const branch = await getCurrentBranch(cwd);
    const raw = await runGit(cwd, ['status', '--porcelain']);
    const files = raw
      .split('\n')
      .filter((l) => l.trim().length > 0)
      .map((line) => ({
        status: line.slice(0, 2).trim() || 'M',
        path: line.slice(3).trim(),
      }));
    return { isRepo: true, branch, files };
  } catch {
    return { isRepo: false, branch: 'no-git', files: [] };
  }
}

export async function getGitDiff(cwd: string): Promise<string> {
  try {
    const tracked = await runGit(cwd, ['diff', 'HEAD']);
    if (tracked.trim()) return tracked;
    const unstaged = await runGit(cwd, ['diff']);
    return unstaged;
  } catch {
    try {
      return await runGit(cwd, ['diff']);
    } catch {
      return '';
    }
  }
}

export async function commitChanges(cwd: string, message: string): Promise<{ ok: boolean; output: string }> {
  const msg = message.trim();
  if (!msg) return { ok: false, output: 'Pesan commit tidak boleh kosong.' };
  try {
    await runGit(cwd, ['add', '-A']);
    const out = await runGit(cwd, ['commit', '-m', msg]);
    return { ok: true, output: out.trim() };
  } catch (err) {
    return { ok: false, output: err instanceof Error ? err.message : String(err) };
  }
}

const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', '.data', '.next', '.turbo', 'coverage']);

export function listWorkspaceFiles(cwd: string, maxFiles = 200): string[] {
  const results: string[] = [];
  function walk(dir: string, relBase: string) {
    if (results.length >= maxFiles) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      if (IGNORED_DIRS.has(entry.name)) continue;
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(path.join(dir, entry.name), rel);
      } else {
        results.push(rel);
      }
    }
  }
  walk(cwd, '');
  return results;
}

export function readWorkspaceFile(cwd: string, relPath: string): { ok: boolean; content: string } {
  const root = path.resolve(cwd);
  const target = path.resolve(root, relPath);
  if (!target.startsWith(root + path.sep) && target !== root) {
    return { ok: false, content: 'Akses di luar folder workspace ditolak.' };
  }
  try {
    const stat = fs.statSync(target);
    if (stat.size > 512 * 1024) {
      return { ok: false, content: 'File terlalu besar untuk ditampilkan (> 512 KB).' };
    }
    return { ok: true, content: fs.readFileSync(target, 'utf8') };
  } catch (err) {
    return { ok: false, content: err instanceof Error ? err.message : String(err) };
  }
}

export function writeWorkspaceFile(cwd: string, relPath: string, content: string): { ok: boolean; message: string } {
  const root = path.resolve(cwd);
  const target = path.resolve(root, relPath);
  if (!target.startsWith(root + path.sep) && target !== root) {
    return { ok: false, message: 'Akses di luar folder workspace ditolak.' };
  }
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf8');
    return { ok: true, message: `Berhasil menulis ${relPath} (${content.length} bytes)` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) };
  }
}

export async function createGitWorktree(
  repoPath: string,
  branchName: string
): Promise<{ ok: boolean; worktreePath: string; branch: string; message: string }> {
  const cleanBranch = branchName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleanBranch) {
    return { ok: false, worktreePath: '', branch: '', message: 'Nama branch tidak valid.' };
  }
  const worktreesRoot = path.resolve(repoPath, '..', `.${path.basename(repoPath)}-worktrees`);
  fs.mkdirSync(worktreesRoot, { recursive: true });
  const dirName = cleanBranch.replace(/\//g, '__');
  const wtPath = path.join(worktreesRoot, dirName);

  if (fs.existsSync(wtPath)) {
    return { ok: true, worktreePath: wtPath, branch: cleanBranch, message: `Menggunakan worktree yang sudah ada di ${wtPath}` };
  }

  try {
    // Try creating a new branch worktree; if branch exists, check it out directly
    try {
      await runGit(repoPath, ['worktree', 'add', '-b', cleanBranch, wtPath]);
    } catch {
      await runGit(repoPath, ['worktree', 'add', wtPath, cleanBranch]);
    }
    return { ok: true, worktreePath: wtPath, branch: cleanBranch, message: `Worktree dibuat di ${wtPath}` };
  } catch (err) {
    return {
      ok: false,
      worktreePath: '',
      branch: cleanBranch,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function listGitWorktrees(repoPath: string): Promise<{ path: string; branch: string }[]> {
  try {
    const out = await runGit(repoPath, ['worktree', 'list', '--porcelain']);
    const list: { path: string; branch: string }[] = [];
    let curPath = '';
    let curBranch = '';
    for (const line of out.split('\n')) {
      if (line.startsWith('worktree ')) {
        if (curPath) list.push({ path: curPath, branch: curBranch || 'detached' });
        curPath = line.slice(9).trim();
        curBranch = '';
      } else if (line.startsWith('branch ')) {
        curBranch = line.slice(7).trim().replace(/^refs\/heads\//, '');
      }
    }
    if (curPath) list.push({ path: curPath, branch: curBranch || 'detached' });
    return list;
  } catch {
    return [];
  }
}
