import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, Github, Lock, LogOut, RefreshCw, Search, Terminal } from 'lucide-react';
import { api } from '../api';
import type { GithubRepo, GithubStatus } from '../types';

const inputCls =
  'w-full bg-black border border-[#1F1F1F] focus:border-[#2C2C2C] focus:outline-none rounded-[7px] px-3 py-2 text-[13px] text-[#ECECEC] placeholder:text-[#555555]';
const ghostBtn =
  'h-[32px] px-3 rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[12.5px] text-[#ECECEC] inline-flex items-center gap-1.5 disabled:opacity-50';
const primaryBtn =
  'h-[32px] px-3.5 rounded-[7px] bg-[#EDEDED] text-black text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50';

const SOURCE_LABEL: Record<string, string> = {
  'gh-cli': 'gh CLI',
  token: 'Personal Access Token',
  oauth: 'Login browser',
  env: 'Env GITHUB_TOKEN',
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const d = Math.floor(diff / 86_400_000);
  if (d > 30) return `${Math.floor(d / 30)} bln lalu`;
  if (d > 0) return `${d} hr lalu`;
  const h = Math.floor(diff / 3_600_000);
  return h > 0 ? `${h} jam lalu` : 'baru saja';
}

export const GithubSettings: React.FC<{
  appSettings: Record<string, string>;
  onSaveAppSettings: (patch: Record<string, string>) => Promise<void>;
  onWorkspaceAdded: (workspaceId: string) => Promise<void>;
  flash: (msg: string) => void;
}> = ({ appSettings, onSaveAppSettings, onWorkspaceAdded, flash }) => {
  const [status, setStatus] = useState<GithubStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [token, setToken] = useState('');
  const [clientId, setClientId] = useState(appSettings.githubClientId || '');
  const [reposDir, setReposDir] = useState(appSettings.reposDir || '');
  const [device, setDevice] = useState<{ userCode: string; verificationUri: string } | null>(null);
  const pollRef = useRef<number | null>(null);

  const [repos, setRepos] = useState<GithubRepo[]>([]);
  const [repoQuery, setRepoQuery] = useState('');
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [cloning, setCloning] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const s = await api.githubStatus();
      setStatus(s);
      setError(s.error || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRepos = useCallback(async (q = '') => {
    setLoadingRepos(true);
    try {
      const res = await api.githubRepos(q);
      setRepos(res.repos);
      if (res.error) setError(res.error);
    } finally {
      setLoadingRepos(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    return () => {
      if (pollRef.current) window.clearTimeout(pollRef.current);
    };
  }, [refresh]);

  useEffect(() => {
    if (status?.connected) loadRepos();
  }, [status?.connected, loadRepos]);

  useEffect(() => {
    setClientId(appSettings.githubClientId || '');
    setReposDir(appSettings.reposDir || '');
  }, [appSettings.githubClientId, appSettings.reposDir]);

  const connectToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    const res = await api.githubConnectToken(token.trim());
    if (!res.ok) {
      setError(res.error || 'Token ditolak GitHub');
      return;
    }
    setToken('');
    flash(`Terhubung sebagai @${res.user?.login}.`);
    await refresh();
  };

  const startDevice = async () => {
    setError('');
    if (clientId !== (appSettings.githubClientId || '')) await onSaveAppSettings({ githubClientId: clientId.trim() });
    const res = await api.githubDeviceStart();
    if (!res.ok || !res.deviceCode) {
      setError(res.error || 'Gagal memulai login browser');
      return;
    }
    setDevice({ userCode: res.userCode || '', verificationUri: res.verificationUri || 'https://github.com/login/device' });
    window.open(res.verificationUri, '_blank', 'noopener');
    let interval = (res.interval || 5) * 1000;
    const deadline = Date.now() + (res.expiresIn || 900) * 1000;
    const tick = async () => {
      if (Date.now() > deadline) {
        setDevice(null);
        setError('Kode login kedaluwarsa, coba lagi.');
        return;
      }
      const p = await api.githubDevicePoll(res.deviceCode!).catch(() => ({ status: 'pending' as const }));
      if (p.status === 'ok') {
        setDevice(null);
        flash('GitHub terhubung lewat browser.');
        await refresh();
        return;
      }
      if (p.status === 'error') {
        setDevice(null);
        setError(('error' in p && p.error) || 'Login dibatalkan');
        return;
      }
      if (p.status === 'slow_down') interval += 5000;
      pollRef.current = window.setTimeout(tick, interval);
    };
    pollRef.current = window.setTimeout(tick, interval);
  };

  const cloneRepo = async (r: GithubRepo) => {
    setCloning(r.fullName);
    setError('');
    try {
      const res = await api.githubClone(r.fullName);
      if (!res.ok || !res.workspace) {
        setError(res.output || 'Clone gagal');
        return;
      }
      flash(res.alreadyExisted ? `${r.fullName} sudah ada — dibuka sebagai workspace.` : `${r.fullName} di-clone ke ${res.path}.`);
      await onWorkspaceAdded(res.workspace.id);
    } finally {
      setCloning(null);
    }
  };

  if (loading && !status) {
    return <div className="text-[12.5px] text-[#7A7A7A] px-1">Memeriksa koneksi GitHub...</div>;
  }

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <div className="px-3.5 py-2 rounded-[8px] bg-[#0D0D0D] border border-[#3A3A3A] text-[12.5px] text-[#CCCCCC] break-words">
          {error}
        </div>
      )}

      {/* Account */}
      <section className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="text-[13.5px] font-semibold inline-flex items-center gap-2">
            <Github size={15} /> Akun GitHub
          </div>
          <button type="button" onClick={refresh} className="text-[#7A7A7A] hover:text-[#ECECEC]" title="Cek ulang">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {status?.connected && status.user ? (
          <div className="flex items-center justify-between gap-3 p-3 rounded-[10px] bg-black border border-[#161616]">
            <div className="flex items-center gap-3 min-w-0">
              {status.user.avatarUrl ? (
                <img src={status.user.avatarUrl} alt="" className="w-9 h-9 rounded-full grayscale border border-[#262626]" />
              ) : (
                <span className="w-9 h-9 rounded-full bg-[#141414] grid place-items-center">
                  <Github size={16} />
                </span>
              )}
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[#ECECEC] truncate">{status.user.name}</div>
                <div className="text-[11.5px] text-[#7A7A7A] font-mono truncate">
                  @{status.user.login} · {SOURCE_LABEL[status.source || ''] || status.source}
                  {status.scopes ? ` · ${status.scopes}` : ''}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <a href={status.user.htmlUrl} target="_blank" rel="noreferrer" className={ghostBtn}>
                <ExternalLink size={12} /> Profil
              </a>
              <button
                type="button"
                className={ghostBtn}
                onClick={async () => {
                  await api.githubDisconnect();
                  setRepos([]);
                  flash('GitHub diputus. Token lokal dihapus.');
                  await refresh();
                }}
              >
                <LogOut size={12} /> Putuskan
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-[12px] text-[#7A7A7A]">
              Pilih salah satu cara. Token disimpan lokal di SQLite, tidak pernah ditulis ke <code>.git/config</code>, dan
              selalu disamarkan di API.
            </p>

            {/* gh CLI */}
            <div className="p-3 rounded-[10px] bg-black border border-[#161616] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13px] font-medium inline-flex items-center gap-1.5">
                  <Terminal size={13} /> GitHub CLI (<code>gh</code>)
                </div>
                <div className="text-[11.5px] text-[#7A7A7A] mt-0.5">
                  {status?.ghCliAvailable
                    ? 'Akun gh yang sudah login terdeteksi di mesin ini.'
                    : 'Belum terdeteksi. Jalankan `gh auth login` di terminal, lalu klik Cek ulang.'}
                </div>
              </div>
              <button
                type="button"
                className={status?.ghCliAvailable ? primaryBtn : ghostBtn}
                disabled={!status?.ghCliAvailable}
                onClick={async () => {
                  const s = await api.githubUseGhCli();
                  setStatus(s);
                  if (s.connected) flash(`Terhubung lewat gh CLI sebagai @${s.user?.login}.`);
                }}
              >
                Pakai gh
              </button>
            </div>

            {/* Browser login */}
            <div className="p-3 rounded-[10px] bg-black border border-[#161616] flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium">Login lewat browser</div>
                  <div className="text-[11.5px] text-[#7A7A7A] mt-0.5">
                    Pakai Client ID dari GitHub OAuth App (Settings → Developer settings → OAuth Apps, aktifkan Device Flow).
                  </div>
                </div>
                <button type="button" className={primaryBtn} disabled={!clientId.trim() || Boolean(device)} onClick={startDevice}>
                  Login GitHub
                </button>
              </div>
              <input
                className={`${inputCls} font-mono`}
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="Ov23li... (OAuth App Client ID)"
              />
              {device && (
                <div className="flex items-center justify-between gap-3 p-2.5 rounded-[8px] bg-[#0D0D0D] border border-[#242424]">
                  <div className="text-[12px] text-[#8E8E8E]">
                    Masukkan kode ini di{' '}
                    <a href={device.verificationUri} target="_blank" rel="noreferrer" className="text-[#ECECEC] underline">
                      {device.verificationUri.replace('https://', '')}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(device.userCode)}
                    className="font-mono text-[15px] tracking-[0.15em] text-[#ECECEC] inline-flex items-center gap-2"
                    title="Salin kode"
                  >
                    {device.userCode} <Copy size={12} className="text-[#7A7A7A]" />
                  </button>
                </div>
              )}
            </div>

            {/* PAT */}
            <form onSubmit={connectToken} className="p-3 rounded-[10px] bg-black border border-[#161616] flex flex-col gap-2.5">
              <div>
                <div className="text-[13px] font-medium">Personal Access Token</div>
                <div className="text-[11.5px] text-[#7A7A7A] mt-0.5">
                  Fine-grained token dengan akses Contents &amp; Pull requests (Read and write), atau classic token scope{' '}
                  <code>repo</code>.
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  className={`${inputCls} font-mono`}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="github_pat_... / ghp_..."
                  autoComplete="off"
                />
                <button type="submit" className={primaryBtn} disabled={!token.trim()}>
                  Hubungkan
                </button>
              </div>
            </form>
          </div>
        )}
      </section>

      {/* Repositories */}
      {status?.connected && (
        <section className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[13.5px] font-semibold">Repositories</div>
              <div className="text-[11.5px] text-[#7A7A7A] mt-0.5">
                Clone repo lalu langsung jadi workspace. Lokasi: <code className="text-[#CCCCCC]">{status.reposDir}</code>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadRepos(repoQuery);
              }}
              className="relative w-full sm:w-[240px]"
            >
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#555555]" />
              <input
                className={`${inputCls} pl-8 h-[32px] py-0`}
                value={repoQuery}
                onChange={(e) => setRepoQuery(e.target.value)}
                placeholder="Cari repo..."
              />
            </form>
          </div>

          <div className="flex flex-col max-h-[420px] overflow-y-auto rounded-[10px] border border-[#161616] divide-y divide-[#141414]">
            {loadingRepos && repos.length === 0 && <div className="p-3 text-[12px] text-[#7A7A7A]">Memuat repo...</div>}
            {!loadingRepos && repos.length === 0 && <div className="p-3 text-[12px] text-[#7A7A7A]">Tidak ada repo.</div>}
            {repos.map((r) => (
              <div key={r.fullName} className="px-3 py-2.5 bg-black flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] text-[#ECECEC] inline-flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{r.fullName}</span>
                    {r.private && <Lock size={11} className="text-[#7A7A7A] shrink-0" />}
                  </div>
                  <div className="text-[11.5px] text-[#555555] truncate">
                    {[r.language, r.defaultBranch, timeAgo(r.updatedAt), r.description].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <button
                  type="button"
                  className={ghostBtn}
                  disabled={cloning !== null}
                  onClick={() => cloneRepo(r)}
                >
                  {cloning === r.fullName ? 'Cloning...' : 'Clone'}
                </button>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-1">
            <input
              className={`${inputCls} font-mono text-[12px]`}
              value={reposDir}
              onChange={(e) => setReposDir(e.target.value)}
              placeholder="~/switchboard-repos (folder tujuan clone)"
            />
            <button
              type="button"
              className={ghostBtn}
              onClick={async () => {
                await onSaveAppSettings({ reposDir: reposDir.trim() });
                flash('Folder clone tersimpan.');
                await refresh();
              }}
            >
              Simpan
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
