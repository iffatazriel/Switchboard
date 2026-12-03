import React, { useEffect, useState } from 'react';
import { ChevronDown, ExternalLink, GitPullRequest, Github } from 'lucide-react';
import { api } from '../api';
import type { GithubPrResult, GithubRepoInfo } from '../types';

const fieldCls =
  'w-full bg-black border border-[#1F1F1F] rounded-[6px] px-2.5 py-1.5 text-[12px] text-[#ECECEC] placeholder:text-[#555555] focus:outline-none focus:border-[#2C2C2C]';

export const GithubPrPanel: React.FC<{
  workspaceId: string;
  sessionId: string | null;
  refreshKey: number;
  onPushed: () => void;
}> = ({ workspaceId, sessionId, refreshKey, onPushed }) => {
  const [info, setInfo] = useState<GithubRepoInfo | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [draft, setDraft] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GithubPrResult | null>(null);

  const load = async () => {
    try {
      setInfo(await api.githubRepoInfo(workspaceId, sessionId || undefined));
    } catch {
      setInfo(null);
    }
  };

  useEffect(() => {
    load();
    setResult(null);
  }, [workspaceId, sessionId, refreshKey]);

  if (!info?.linked) return null;

  const notConnected = info.error === 'GitHub belum terhubung';
  const onBase = info.branch === info.defaultBranch;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await api.githubCreatePr({
        workspaceId,
        sessionId: sessionId || undefined,
        title: title.trim(),
        body,
        base: info.defaultBranch,
        draft,
      });
      setResult(res);
      if (res.ok) {
        setFormOpen(false);
        setTitle('');
        setBody('');
        onPushed();
        load();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-b border-[#161616]">
      <div className="px-4 py-2 flex items-center justify-between gap-2">
        <a
          href={info.htmlUrl}
          target="_blank"
          rel="noreferrer"
          className="min-w-0 inline-flex items-center gap-1.5 text-[12px] text-[#CCCCCC] hover:text-[#ECECEC]"
          title="Buka repo di GitHub"
        >
          <Github size={13} className="shrink-0" />
          <span className="truncate">{info.fullName}</span>
          <span className="font-mono text-[11px] text-[#555555] truncate">
            {info.branch}
            {info.defaultBranch && !onBase ? ` → ${info.defaultBranch}` : ''}
          </span>
        </a>
        {notConnected ? (
          <span className="text-[11px] text-[#7A7A7A] shrink-0">Hubungkan di Settings → GitHub</span>
        ) : info.currentPull ? (
          <a
            href={info.currentPull.htmlUrl}
            target="_blank"
            rel="noreferrer"
            className="h-[26px] px-2.5 rounded-[6px] bg-[#141414] border border-[#1F1F1F] text-[11.5px] text-[#ECECEC] inline-flex items-center gap-1.5 shrink-0"
          >
            <GitPullRequest size={12} /> PR #{info.currentPull.number} <ExternalLink size={10} />
          </a>
        ) : (
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="h-[26px] px-2.5 rounded-[6px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[11.5px] text-[#ECECEC] inline-flex items-center gap-1.5 shrink-0"
          >
            <GitPullRequest size={12} /> Buat PR
          </button>
        )}
      </div>

      {info.currentPull && !notConnected && (info.dirty || (info.ahead || 0) > 0) && (
        <div className="px-4 pb-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const res = await api.githubCreatePr({
                  workspaceId,
                  sessionId: sessionId || undefined,
                  title: info.currentPull!.title,
                  base: info.currentPull!.base,
                });
                setResult(res);
                onPushed();
                load();
              } finally {
                setBusy(false);
              }
            }}
            className="w-full h-[28px] rounded-[6px] bg-[#EDEDED] text-black text-[12px] font-semibold disabled:opacity-40"
          >
            {busy ? 'Pushing...' : `Push perubahan ke PR #${info.currentPull.number}`}
          </button>
        </div>
      )}

      {formOpen && !notConnected && (
        <form onSubmit={submit} className="px-4 pb-3 flex flex-col gap-2">
          <input className={fieldCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul PR" autoFocus />
          <textarea
            rows={3}
            className={`${fieldCls} resize-y`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Deskripsi (opsional)"
          />
          <div className="text-[11px] text-[#555555]">
            {onBase ? 'Branch baru dibuat otomatis. ' : ''}
            {info.dirty ? 'Perubahan yang belum di-commit ikut di-commit dengan judul PR.' : ''}
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8E8E8E] cursor-pointer select-none">
              <input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} className="accent-[#EDEDED]" />
              Draft
            </label>
            <button
              type="submit"
              disabled={busy || !title.trim()}
              className="h-[28px] px-3 rounded-[6px] bg-[#EDEDED] text-black text-[12px] font-semibold disabled:opacity-40"
            >
              {busy ? 'Pushing...' : 'Push & Buat PR'}
            </button>
          </div>
        </form>
      )}

      {result && (
        <div className="px-4 pb-2.5 text-[11.5px]">
          {result.ok && result.url ? (
            <a href={result.url} target="_blank" rel="noreferrer" className="text-[#ECECEC] underline inline-flex items-center gap-1">
              {result.created ? 'PR dibuat' : 'PR diperbarui'}: #{result.number} <ExternalLink size={10} />
            </a>
          ) : (
            <div className="text-[#CCCCCC] whitespace-pre-wrap break-words">{result.error}</div>
          )}
          {result.log && <div className="mt-1 font-mono text-[10.5px] text-[#555555] whitespace-pre-wrap">{result.log}</div>}
        </div>
      )}

      {info.pulls.length > 0 && (
        <div className="px-4 pb-2">
          <button
            type="button"
            onClick={() => setListOpen((v) => !v)}
            className="text-[11px] text-[#7A7A7A] hover:text-[#ECECEC] inline-flex items-center gap-1"
          >
            <ChevronDown size={11} className={listOpen ? '' : '-rotate-90'} /> Open PRs · {info.pulls.length}
          </button>
          {listOpen && (
            <div className="mt-1.5 flex flex-col">
              {info.pulls.map((p) => (
                <a
                  key={p.number}
                  href={p.htmlUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="py-1 flex items-center gap-2 text-[11.5px] text-[#CCCCCC] hover:text-[#ECECEC] min-w-0"
                >
                  <span className="font-mono text-[#555555] shrink-0">#{p.number}</span>
                  <span className="truncate">{p.title}</span>
                  {p.draft && <span className="text-[10px] text-[#555555] shrink-0">draft</span>}
                  <span className="ml-auto font-mono text-[10.5px] text-[#555555] shrink-0">@{p.author}</span>
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
