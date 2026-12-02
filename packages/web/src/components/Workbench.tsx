import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { api } from '../api';
import type { PlanItem, Workspace } from '../types';

interface WorkbenchProps {
  open: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  workspace: Workspace | null;
  sessionId: string | null;
  planItems: PlanItem[];
  onRefreshPlan: () => void;
}

type WbTab = 'changes' | 'terminal' | 'files' | 'plan' | 'preview';

export const Workbench: React.FC<WorkbenchProps> = ({
  open,
  mobileOpen,
  onCloseMobile,
  workspace,
  sessionId,
  planItems,
  onRefreshPlan,
}) => {
  const [tab, setTab] = useState<WbTab>('changes');
  const [gitFiles, setGitFiles] = useState<{ path: string; status: string }[]>([]);
  const [diffText, setDiffText] = useState('');
  const [commitMsg, setCommitMsg] = useState('');
  const [commitFeedback, setCommitFeedback] = useState('');

  const [files, setFiles] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState('');

  const [termLog, setTermLog] = useState('');
  const [termCmd, setTermCmd] = useState('');
  const [termBusy, setTermBusy] = useState(false);

  const [newPlanText, setNewPlanText] = useState('');
  const [previewUrl, setPreviewUrl] = useState('http://localhost:3000');
  const [previewLoaded, setPreviewLoaded] = useState(false);

  const refreshGit = async () => {
    if (!workspace) return;
    const [st, df] = await Promise.all([api.gitStatus(workspace.id, sessionId), api.gitDiff(workspace.id, sessionId)]);
    setGitFiles(st.files);
    setDiffText(df.diff);
  };

  const refreshFiles = async () => {
    if (!workspace) return;
    const res = await api.listFiles(workspace.id, sessionId);
    setFiles(res.files);
  };

  useEffect(() => {
    if (!workspace) return;
    refreshGit();
    refreshFiles();
  }, [workspace?.id, sessionId]);

  const handleReadFile = async (rel: string) => {
    if (!workspace) return;
    setSelectedFile(rel);
    const res = await api.readFile(workspace.id, rel, sessionId);
    setFileContent(res.content);
  };

  const handleCommit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !commitMsg.trim()) return;
    const res = await api.gitCommit(workspace.id, commitMsg, sessionId);
    setCommitFeedback(res.output);
    if (res.ok) {
      setCommitMsg('');
      refreshGit();
    }
  };

  const handleExec = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !termCmd.trim() || termBusy) return;
    const cmd = termCmd.trim();
    setTermCmd('');
    setTermBusy(true);
    setTermLog((prev) => `${prev ? prev + '\n\n' : ''}$ ${cmd}`);
    try {
      const res = await api.execTerminal(workspace.id, cmd, sessionId);
      setTermLog((prev) => `${prev}\n${res.output}`);
      refreshGit();
    } finally {
      setTermBusy(false);
    }
  };

  const handleAddPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId || !newPlanText.trim()) return;
    await api.addPlan(sessionId, newPlanText);
    setNewPlanText('');
    onRefreshPlan();
  };

  if (!open && !mobileOpen) return null;

  const donePlan = planItems.filter((p) => p.done).length;

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/75 z-30 lg:hidden"
        />
      )}
      <aside
        aria-label="Workbench"
        className={`bg-[#060606] border-l border-[#161616] min-h-0 flex-col ${
          mobileOpen
            ? 'fixed right-0 top-0 bottom-0 z-40 w-[92vw] max-w-[480px] flex lg:static lg:w-[44%] lg:min-w-[340px] lg:max-w-[620px]'
            : 'hidden lg:flex w-[44%] min-w-[340px] max-w-[620px]'
        }`}
      >
      {/* Tabs */}
      <div className="h-[52px] px-3.5 border-b border-[#161616] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto" role="tablist">
          {(
            [
              ['changes', 'Changes', gitFiles.length > 0 ? String(gitFiles.length) : undefined],
              ['terminal', 'Terminal'],
              ['files', 'Files'],
              ['plan', 'Plan', planItems.length > 0 ? `${donePlan}/${planItems.length}` : undefined],
              ['preview', 'Preview'],
            ] as [WbTab, string, string?][]
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`h-[30px] px-2.5 rounded-[7px] text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                tab === id
                  ? 'bg-[#141414] text-[#ECECEC]'
                  : 'text-[#8E8E8E] hover:text-[#ECECEC] hover:bg-[#0D0D0D]'
              }`}
            >
              <span>{label}</span>
              {count && <span className="font-mono text-[11px] text-[#555555]">{count}</span>}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              refreshGit();
              refreshFiles();
            }}
            aria-label="Muat ulang workspace"
            className="w-7 h-7 rounded-[6px] grid place-items-center text-[#555555] hover:text-[#ECECEC] hover:bg-[#141414]"
          >
            <RefreshCw size={13} />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup Workbench"
            className="lg:hidden w-7 h-7 rounded-[6px] grid place-items-center text-[#555555] hover:text-[#ECECEC] hover:bg-[#141414]"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto min-h-0 flex flex-col">
        {tab === 'changes' && (
          <div className="flex flex-col flex-1">
            <form onSubmit={handleCommit} className="px-4 py-2.5 border-b border-[#161616] flex items-center gap-2">
              <input
                type="text"
                value={commitMsg}
                onChange={(e) => setCommitMsg(e.target.value)}
                placeholder="Pesan commit..."
                className="flex-1 h-[30px] bg-black border border-[#1F1F1F] rounded-[6px] px-2.5 text-[12px] text-[#ECECEC] placeholder:text-[#555555] focus:outline-none focus:border-[#2C2C2C]"
              />
              <button
                type="submit"
                disabled={!commitMsg.trim() || gitFiles.length === 0}
                className="h-[30px] px-3 rounded-[6px] bg-[#EDEDED] text-black text-[12px] font-semibold disabled:opacity-30"
              >
                Commit
              </button>
            </form>
            {commitFeedback && (
              <div className="px-4 py-2 text-[11.5px] font-mono text-[#8E8E8E] border-b border-[#161616] whitespace-pre-wrap">
                {commitFeedback}
              </div>
            )}
            <div className="p-4 flex flex-col gap-3">
              {gitFiles.length === 0 ? (
                <div className="py-10 text-center text-[13px] text-[#555555]">
                  Working tree bersih. Perubahan file dari agent atau terminal akan muncul di sini.
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-1">
                    {gitFiles.map((f) => (
                      <button
                        key={f.path}
                        type="button"
                        onClick={() => {
                          setTab('files');
                          handleReadFile(f.path);
                        }}
                        className="px-2.5 py-1.5 rounded-[6px] bg-[#0D0D0D] border border-[#161616] flex items-center justify-between font-mono text-[11.5px] text-left hover:border-[#2C2C2C]"
                      >
                        <span className="truncate text-[#ECECEC]">{f.path}</span>
                        <span className="text-[#8E8E8E] shrink-0 ml-2">{f.status}</span>
                      </button>
                    ))}
                  </div>
                  {diffText && (
                    <div className="border border-[#161616] rounded-[10px] bg-black overflow-hidden">
                      <pre className="py-2 font-mono text-[11.5px] leading-relaxed overflow-x-auto">
                        {diffText.split('\n').slice(0, 400).map((line, idx) => {
                          const cls = line.startsWith('+') && !line.startsWith('+++')
                            ? 'bg-[rgba(74,222,128,0.07)] text-[#86EFAC]'
                            : line.startsWith('-') && !line.startsWith('---')
                              ? 'bg-[rgba(248,113,113,0.08)] text-[#FCA5A5]'
                              : line.startsWith('@@')
                                ? 'text-[#555555]'
                                : 'text-[#8E8E8E]';
                          return (
                            <div key={idx} className={`px-3 ${cls}`}>
                              {line || ' '}
                            </div>
                          );
                        })}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'terminal' && (
          <div className="flex-1 bg-black p-4 font-mono text-[12px] leading-relaxed flex flex-col gap-2">
            <div className="text-[#555555] text-[11px]">{workspace?.path}</div>
            <pre className="flex-1 whitespace-pre-wrap break-words text-[#CCCCCC] overflow-y-auto">
              {termLog || 'Jalankan perintah shell lokal di folder workspace ini (misal: git status, ls -la, pnpm test).'}
            </pre>
            <form onSubmit={handleExec} className="flex items-center gap-2 border-t border-[#161616] pt-2.5">
              <span className="text-[#555555]">$</span>
              <input
                type="text"
                value={termCmd}
                onChange={(e) => setTermCmd(e.target.value)}
                disabled={termBusy}
                placeholder="Ketik perintah lalu Enter..."
                className="flex-1 bg-transparent border-none outline-none text-[#ECECEC] placeholder:text-[#555555]"
              />
            </form>
          </div>
        )}

        {tab === 'files' && (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="p-2.5 flex flex-col gap-0.5 max-h-[42%] overflow-y-auto border-b border-[#161616]">
              {files.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => handleReadFile(f)}
                  className={`px-2.5 py-1.5 rounded-[6px] font-mono text-[11.5px] text-left truncate transition-colors ${
                    selectedFile === f
                      ? 'bg-[#141414] text-[#ECECEC]'
                      : 'text-[#8E8E8E] hover:bg-[#0D0D0D] hover:text-[#ECECEC]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto p-3.5 bg-black">
              {selectedFile ? (
                <pre className="font-mono text-[11.5px] leading-relaxed text-[#CCCCCC] whitespace-pre-wrap break-words">
                  {fileContent}
                </pre>
              ) : (
                <div className="text-[12.5px] text-[#555555] py-6 text-center">
                  Pilih file di atas untuk membaca isinya.
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'plan' && (
          <div className="p-4 flex flex-col gap-3">
            <form onSubmit={handleAddPlan} className="flex items-center gap-2">
              <input
                type="text"
                value={newPlanText}
                onChange={(e) => setNewPlanText(e.target.value)}
                placeholder="Tambah langkah plan..."
                className="flex-1 h-[32px] bg-black border border-[#1F1F1F] rounded-[7px] px-3 text-[12.5px] text-[#ECECEC] placeholder:text-[#555555] focus:outline-none focus:border-[#2C2C2C]"
              />
              <button
                type="submit"
                disabled={!newPlanText.trim()}
                className="h-[32px] px-2.5 rounded-[7px] bg-[#141414] border border-[#1F1F1F] text-[#ECECEC] hover:bg-[#1A1A1A] disabled:opacity-30"
              >
                <Plus size={14} />
              </button>
            </form>
            {planItems.length === 0 ? (
              <div className="py-8 text-center text-[13px] text-[#555555]">
                Belum ada checklist plan untuk sesi ini.
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                {planItems.map((p) => (
                  <div
                    key={p.id}
                    className="group px-3 py-2.5 rounded-[7px] bg-[#0D0D0D] border border-[#161616] flex items-start gap-2.5 text-[13px]"
                  >
                    <input
                      type="checkbox"
                      checked={p.done}
                      onChange={async () => {
                        await api.togglePlan(p.id, !p.done);
                        onRefreshPlan();
                      }}
                      className="mt-1 accent-[#EDEDED]"
                    />
                    <span className={`flex-1 ${p.done ? 'line-through text-[#555555]' : 'text-[#ECECEC]'}`}>
                      {p.text}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deletePlan(p.id);
                        onRefreshPlan();
                      }}
                      aria-label="Hapus item plan"
                      className="opacity-0 group-hover:opacity-100 text-[#555555] hover:text-[#ECECEC]"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'preview' && (
          <div className="p-4 flex flex-col gap-3 flex-1">
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={previewUrl}
                onChange={(e) => setPreviewUrl(e.target.value)}
                className="flex-1 h-[32px] bg-black border border-[#1F1F1F] rounded-[7px] px-3 font-mono text-[12px] text-[#ECECEC] focus:outline-none focus:border-[#2C2C2C]"
              />
              <button
                type="button"
                onClick={() => setPreviewLoaded(true)}
                className="h-[32px] px-3 rounded-[7px] bg-[#141414] border border-[#1F1F1F] text-[12px] text-[#ECECEC] hover:bg-[#1A1A1A]"
              >
                Muat
              </button>
            </div>
            {previewLoaded ? (
              <iframe
                src={previewUrl}
                title="Local Preview"
                className="flex-1 w-full rounded-[10px] border border-[#161616] bg-white min-h-[300px]"
              />
            ) : (
              <div className="py-12 px-5 border border-dashed border-[#1F1F1F] rounded-[10px] text-center text-[13px] text-[#8E8E8E]">
                Masukkan URL dev server lokal (misal <code>http://localhost:3000</code>) lalu klik <strong>Muat</strong>.
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
    </>
  );
};
