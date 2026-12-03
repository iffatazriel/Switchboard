import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { getAllSettings, setSettings } from './db.js';

const execFileAsync = promisify(execFile);
const API = 'https://api.github.com';

export type GithubAuthSource = 'token' | 'oauth' | 'gh-cli' | 'env' | null;

export interface GithubUser {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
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

let ghCliTokenCache: { token: string; at: number } | null = null;

async function readGhCliToken(): Promise<string> {
  if (ghCliTokenCache && Date.now() - ghCliTokenCache.at < 60_000) return ghCliTokenCache.token;
  try {
    const { stdout } = await execFileAsync('gh', ['auth', 'token'], { timeout: 4000 });
    const token = stdout.trim();
    ghCliTokenCache = { token, at: Date.now() };
    return token;
  } catch {
    ghCliTokenCache = { token: '', at: Date.now() };
    return '';
  }
}

export async function resolveGithubToken(): Promise<{ token: string; source: GithubAuthSource }> {
  const s = getAllSettings();
  if (s.githubToken) {
    return { token: s.githubToken, source: s.githubAuthSource === 'oauth' ? 'oauth' : 'token' };
  }
  if (s.githubUseGhCli !== 'false') {
    const cliToken = await readGhCliToken();
    if (cliToken) return { token: cliToken, source: 'gh-cli' };
  }
  const envToken = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
  if (envToken) return { token: envToken, source: 'env' };
  return { token: '', source: null };
}

async function gh<T>(
  token: string,
  urlPath: string,
  init?: { method?: string; body?: unknown }
): Promise<{ ok: boolean; status: number; data: T; scopes: string }> {
  const res = await fetch(urlPath.startsWith('http') ? urlPath : `${API}${urlPath}`, {
    method: init?.method || 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'switchboard-local',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  return { ok: res.ok, status: res.status, data: data as T, scopes: res.headers.get('x-oauth-scopes') || '' };
}

function mapUser(u: Record<string, unknown>): GithubUser {
  return {
    login: String(u.login || ''),
    name: String(u.name || u.login || ''),
    avatarUrl: String(u.avatar_url || ''),
    htmlUrl: String(u.html_url || ''),
  };
}

export async function getGithubStatus(): Promise<{
  connected: boolean;
  source: GithubAuthSource;
  user: GithubUser | null;
  scopes: string;
  ghCliAvailable: boolean;
  deviceFlowReady: boolean;
  reposDir: string;
  error?: string;
}> {
  const s = getAllSettings();
  const ghCliAvailable = Boolean(await readGhCliToken());
  const deviceFlowReady = Boolean(s.githubClientId || process.env.SWITCHBOARD_GITHUB_CLIENT_ID);
  const reposDir = getReposDir();
  const { token, source } = await resolveGithubToken();
  if (!token) return { connected: false, source: null, user: null, scopes: '', ghCliAvailable, deviceFlowReady, reposDir };
  try {
    const res = await gh<Record<string, unknown>>(token, '/user');
    if (!res.ok) {
      return {
        connected: false,
        source,
        user: null,
        scopes: '',
        ghCliAvailable,
        deviceFlowReady,
        reposDir,
        error: String((res.data as { message?: string })?.message || `HTTP ${res.status}`),
      };
    }
    return { connected: true, source, user: mapUser(res.data), scopes: res.scopes, ghCliAvailable, deviceFlowReady, reposDir };
  } catch (err) {
    return {
      connected: false,
      source,
      user: null,
      scopes: '',
      ghCliAvailable,
      deviceFlowReady,
      reposDir,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function connectWithToken(token: string): Promise<{ ok: boolean; user?: GithubUser; error?: string }> {
  const clean = token.trim();
  if (!clean) return { ok: false, error: 'Token kosong' };
  const res = await gh<Record<string, unknown>>(clean, '/user');
  if (!res.ok) return { ok: false, error: String((res.data as { message?: string })?.message || `HTTP ${res.status}`) };
  setSettings({ githubToken: clean, githubAuthSource: 'token', githubUseGhCli: 'true' });
  return { ok: true, user: mapUser(res.data) };
}

export function disconnectGithub(): void {
  // Also stop auto-using gh CLI so "disconnect" actually disconnects
  setSettings({ githubToken: '', githubAuthSource: '', githubUseGhCli: 'false' });
}

export function useGhCli(): void {
  setSettings({ githubToken: '', githubAuthSource: '', githubUseGhCli: 'true' });
  ghCliTokenCache = null;
}

// OAuth Device Flow (requires a GitHub OAuth App client ID with Device Flow enabled)
function getClientId(): string {
  return getAllSettings().githubClientId || process.env.SWITCHBOARD_GITHUB_CLIENT_ID || '';
}

export async function startDeviceFlow(): Promise<{
  ok: boolean;
  deviceCode?: string;
  userCode?: string;
  verificationUri?: string;
  interval?: number;
  expiresIn?: number;
  error?: string;
}> {
  const clientId = getClientId();
  if (!clientId) return { ok: false, error: 'Client ID OAuth App belum diisi.' };
  const res = await fetch('https://github.com/login/device/code', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, scope: 'repo read:user read:org' }),
    signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || !data.device_code) {
    return { ok: false, error: String(data.error_description || data.error || `HTTP ${res.status}`) };
  }
  return {
    ok: true,
    deviceCode: String(data.device_code),
    userCode: String(data.user_code),
    verificationUri: String(data.verification_uri),
    interval: Number(data.interval || 5),
    expiresIn: Number(data.expires_in || 900),
  };
}

export async function pollDeviceFlow(
  deviceCode: string
): Promise<{ status: 'pending' | 'slow_down' | 'ok' | 'error'; user?: GithubUser; error?: string }> {
  const clientId = getClientId();
  if (!clientId) return { status: 'error', error: 'Client ID OAuth App belum diisi.' };
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      device_code: deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (data.access_token) {
    const token = String(data.access_token);
    const userRes = await gh<Record<string, unknown>>(token, '/user');
    setSettings({ githubToken: token, githubAuthSource: 'oauth', githubUseGhCli: 'true' });
    return { status: 'ok', user: userRes.ok ? mapUser(userRes.data) : undefined };
  }
  if (data.error === 'authorization_pending') return { status: 'pending' };
  if (data.error === 'slow_down') return { status: 'slow_down' };
  return { status: 'error', error: String(data.error_description || data.error || 'Gagal') };
}

export async function listGithubRepos(query = ''): Promise<{ repos: GithubRepo[]; error?: string }> {
  const { token } = await resolveGithubToken();
  if (!token) return { repos: [], error: 'GitHub belum terhubung' };
  const res = await gh<Record<string, unknown>[]>(
    token,
    '/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member'
  );
  if (!res.ok) return { repos: [], error: String((res.data as unknown as { message?: string })?.message || res.status) };
  const q = query.trim().toLowerCase();
  const repos = (res.data || [])
    .map((r) => ({
      fullName: String(r.full_name),
      name: String(r.name),
      owner: String((r.owner as Record<string, unknown>)?.login || ''),
      private: Boolean(r.private),
      description: String(r.description || ''),
      defaultBranch: String(r.default_branch || 'main'),
      htmlUrl: String(r.html_url),
      cloneUrl: String(r.clone_url),
      updatedAt: String(r.updated_at || ''),
      language: String(r.language || ''),
    }))
    .filter((r) => !q || r.fullName.toLowerCase().includes(q) || r.description.toLowerCase().includes(q));
  return { repos };
}

export function getReposDir(): string {
  const custom = getAllSettings().reposDir?.trim();
  return custom ? path.resolve(custom.replace(/^~(?=$|\/)/, os.homedir())) : path.join(os.homedir(), 'switchboard-repos');
}

// Pass the token via an HTTP header for one git invocation so it is never written to .git/config
function authArgs(token: string): string[] {
  const basic = Buffer.from(`x-access-token:${token}`).toString('base64');
  return ['-c', `http.https://github.com/.extraheader=AUTHORIZATION: basic ${basic}`];
}

function redact(text: string, token: string): string {
  return token ? text.split(token).join('***') : text;
}

export async function cloneGithubRepo(
  fullName: string
): Promise<{ ok: boolean; path?: string; output: string; alreadyExisted?: boolean }> {
  if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(fullName)) {
    return { ok: false, output: 'Nama repo tidak valid' };
  }
  const { token } = await resolveGithubToken();
  const reposDir = getReposDir();
  fs.mkdirSync(reposDir, { recursive: true });
  const target = path.join(reposDir, fullName.split('/')[1]);
  if (fs.existsSync(path.join(target, '.git'))) {
    return { ok: true, path: target, output: 'Repo sudah ada di disk, langsung dipakai.', alreadyExisted: true };
  }
  try {
    const { stdout, stderr } = await execFileAsync(
      'git',
      [...(token ? authArgs(token) : []), 'clone', `https://github.com/${fullName}.git`, target],
      { timeout: 300_000, maxBuffer: 10 * 1024 * 1024 }
    );
    return { ok: true, path: target, output: redact(`${stdout}${stderr}`.trim() || 'Clone selesai.', token) };
  } catch (err) {
    const e = err as { stderr?: string; message?: string };
    return { ok: false, output: redact(e.stderr || e.message || String(err), token) };
  }
}

async function git(cwd: string, args: string[], timeout = 60_000): Promise<string> {
  const { stdout } = await execFileAsync('git', args, { cwd, timeout, maxBuffer: 10 * 1024 * 1024 });
  return stdout.trim();
}

export async function getRepoFromCwd(cwd: string): Promise<{ owner: string; repo: string } | null> {
  try {
    const url = await git(cwd, ['remote', 'get-url', 'origin']);
    const m = url.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/);
    return m ? { owner: m[1], repo: m[2] } : null;
  } catch {
    return null;
  }
}

function mapPull(p: Record<string, unknown>): GithubPull {
  return {
    number: Number(p.number),
    title: String(p.title || ''),
    htmlUrl: String(p.html_url || ''),
    state: String(p.state || ''),
    draft: Boolean(p.draft),
    head: String((p.head as Record<string, unknown>)?.ref || ''),
    base: String((p.base as Record<string, unknown>)?.ref || ''),
    author: String((p.user as Record<string, unknown>)?.login || ''),
    updatedAt: String(p.updated_at || ''),
  };
}

export async function getRepoInfo(cwd: string): Promise<{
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
}> {
  const repo = await getRepoFromCwd(cwd);
  if (!repo) return { linked: false, pulls: [] };
  const fullName = `${repo.owner}/${repo.repo}`;
  let branch = '';
  let dirty = false;
  try {
    branch = await git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
    dirty = (await git(cwd, ['status', '--porcelain'])).length > 0;
  } catch {
    /* ignore */
  }
  const { token } = await resolveGithubToken();
  if (!token) return { linked: true, fullName, htmlUrl: `https://github.com/${fullName}`, branch, dirty, pulls: [], error: 'GitHub belum terhubung' };
  const [repoRes, pullsRes] = await Promise.all([
    gh<Record<string, unknown>>(token, `/repos/${fullName}`),
    gh<Record<string, unknown>[]>(token, `/repos/${fullName}/pulls?state=open&per_page=15&sort=updated&direction=desc`),
  ]);
  const pulls = pullsRes.ok ? (pullsRes.data || []).map(mapPull) : [];
  const defaultBranch = repoRes.ok ? String(repoRes.data.default_branch || 'main') : 'main';
  let ahead = 0;
  try {
    ahead = Number(await git(cwd, ['rev-list', '--count', `origin/${defaultBranch}..HEAD`])) || 0;
  } catch {
    ahead = 0;
  }
  return {
    linked: true,
    fullName,
    htmlUrl: `https://github.com/${fullName}`,
    branch,
    defaultBranch,
    dirty,
    ahead,
    pulls,
    currentPull: pulls.find((p) => p.head === branch) || null,
    error: repoRes.ok ? undefined : String((repoRes.data as { message?: string })?.message || repoRes.status),
  };
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'changes'
  );
}

export async function pushAndCreatePr(
  cwd: string,
  input: { title: string; body?: string; base?: string; draft?: boolean; commitMessage?: string }
): Promise<{ ok: boolean; url?: string; number?: number; branch?: string; created?: boolean; log: string; error?: string }> {
  const log: string[] = [];
  const title = input.title.trim();
  if (!title) return { ok: false, log: '', error: 'Judul PR wajib diisi' };
  const repo = await getRepoFromCwd(cwd);
  if (!repo) return { ok: false, log: '', error: 'Workspace ini tidak punya remote origin GitHub' };
  const fullName = `${repo.owner}/${repo.repo}`;
  const { token } = await resolveGithubToken();
  if (!token) return { ok: false, log: '', error: 'GitHub belum terhubung. Buka Settings → GitHub.' };

  try {
    const repoRes = await gh<Record<string, unknown>>(token, `/repos/${fullName}`);
    const base = input.base?.trim() || (repoRes.ok ? String(repoRes.data.default_branch || 'main') : 'main');
    let branch = await git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);

    if (branch === base || branch === 'HEAD') {
      branch = `switchboard/${slugify(title)}-${Date.now().toString(36)}`;
      await git(cwd, ['checkout', '-b', branch]);
      log.push(`Branch baru dibuat: ${branch}`);
    }

    const dirty = (await git(cwd, ['status', '--porcelain'])).length > 0;
    if (dirty) {
      await git(cwd, ['add', '-A']);
      await git(cwd, ['commit', '-m', input.commitMessage?.trim() || title]);
      log.push('Perubahan di-commit otomatis.');
    }

    const pushOut = await execFileAsync('git', [...authArgs(token), 'push', '-u', 'origin', `HEAD:refs/heads/${branch}`], {
      cwd,
      timeout: 180_000,
      maxBuffer: 10 * 1024 * 1024,
    });
    log.push(redact(`${pushOut.stdout}${pushOut.stderr}`.trim() || `Push ${branch} selesai.`, token));

    const prRes = await gh<Record<string, unknown>>(token, `/repos/${fullName}/pulls`, {
      method: 'POST',
      body: { title, body: input.body || '', head: branch, base, draft: Boolean(input.draft) },
    });
    if (prRes.ok) {
      log.push(`PR #${prRes.data.number} dibuat.`);
      return { ok: true, url: String(prRes.data.html_url), number: Number(prRes.data.number), branch, created: true, log: log.join('\n') };
    }
    // PR already exists for this branch: return it
    const existing = await gh<Record<string, unknown>[]>(
      token,
      `/repos/${fullName}/pulls?state=open&head=${encodeURIComponent(`${repo.owner}:${branch}`)}`
    );
    if (existing.ok && existing.data?.[0]) {
      log.push('PR untuk branch ini sudah ada — perubahan terbaru sudah di-push ke PR tersebut.');
      return {
        ok: true,
        url: String(existing.data[0].html_url),
        number: Number(existing.data[0].number),
        branch,
        created: false,
        log: log.join('\n'),
      };
    }
    const msg = (prRes.data as { message?: string; errors?: { message?: string }[] }) || {};
    return {
      ok: false,
      branch,
      log: log.join('\n'),
      error: [msg.message, ...(msg.errors || []).map((e) => e.message)].filter(Boolean).join(' — ') || `HTTP ${prRes.status}`,
    };
  } catch (err) {
    const e = err as { stderr?: string; message?: string };
    return { ok: false, log: log.join('\n'), error: redact(e.stderr || e.message || String(err), token) };
  }
}
