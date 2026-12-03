import React, { useEffect, useState } from 'react';
import {
  Brain,
  Check,
  Cpu,
  Download,
  FolderOpen,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Shield,
  Sliders,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import {
  DEFAULT_CAPABILITIES,
  type ActiveSection,
  type AgentCapabilities,
  type AgentConfig,
  type LearningSettings,
  type ModelOption,
  type PermissionMode,
  type ReasoningEffort,
  type SystemInfo,
  type Workspace,
} from '../types';
import { AgentLogo } from './AgentLogo';

type SettingsTab = 'general' | 'agents' | 'workspaces' | 'safety' | 'learning' | 'system';

const inputCls =
  'w-full bg-black border border-[#1F1F1F] focus:border-[#2C2C2C] focus:outline-none rounded-[7px] px-3 py-2 text-[13px] text-[#ECECEC] placeholder:text-[#555555]';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}j ${m}m`;
  if (m > 0) return `${m}m ${s}d`;
  return `${s}d`;
}

const ToggleRow: React.FC<{
  title: string;
  desc: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}> = ({ title, desc, checked, onChange }) => (
  <label className="flex items-center justify-between gap-4 py-2.5 border-b border-[#141414] last:border-b-0 cursor-pointer select-none">
    <div className="min-w-0">
      <div className="text-[13px] font-medium text-[#ECECEC]">{title}</div>
      <div className="text-[11.5px] text-[#7A7A7A] mt-0.5">{desc}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`w-9 h-5 rounded-full transition-colors relative shrink-0 border ${
        checked ? 'bg-[#EDEDED] border-[#EDEDED]' : 'bg-[#141414] border-[#262626]'
      }`}
    >
      <span
        className={`block w-3.5 h-3.5 rounded-full transition-transform ${
          checked ? 'translate-x-[18px] bg-black' : 'translate-x-[2px] bg-[#666666]'
        }`}
      />
    </button>
  </label>
);

export const SettingsView: React.FC<{
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  onSelectWorkspace: (id: string) => void;
  agents: AgentConfig[];
  appSettings: Record<string, string>;
  learningSettings: LearningSettings;
  pendingLearningsCount: number;
  onSaveAppSettings: (patch: Record<string, string>) => Promise<void>;
  onResetLayout: () => void;
  onNavigateSection: (sec: ActiveSection) => void;
  onRefreshAll: () => Promise<void>;
}> = ({
  workspaces,
  activeWorkspace,
  onSelectWorkspace,
  agents,
  appSettings,
  learningSettings,
  pendingLearningsCount,
  onSaveAppSettings,
  onResetLayout,
  onNavigateSection,
  onRefreshAll,
}) => {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [statusMsg, setStatusMsg] = useState('');
  const [saving, setSaving] = useState(false);

  // General & Preferences state
  const [defaultAgentId, setDefaultAgentId] = useState(appSettings.defaultAgentId || 'claude-cli');
  const [defaultEffort, setDefaultEffort] = useState<ReasoningEffort>(
    (['low', 'medium', 'high', 'max'].includes(appSettings.defaultReasoningEffort || '')
      ? appSettings.defaultReasoningEffort
      : 'medium') as ReasoningEffort
  );
  const [defaultViewMode, setDefaultViewMode] = useState<'chat' | 'cli'>(
    appSettings.defaultViewMode === 'cli' ? 'cli' : 'chat'
  );
  const [defaultIncludeDiff, setDefaultIncludeDiff] = useState(appSettings.defaultIncludeDiff !== 'false');
  const [globalSystemPrompt, setGlobalSystemPrompt] = useState(appSettings.globalSystemPrompt || '');

  // Workspaces & Git state
  const [wsPath, setWsPath] = useState('');
  const [wsName, setWsName] = useState('');
  const [autoWorktree, setAutoWorktree] = useState(appSettings.autoCreateWorktree === 'true');
  const [defaultShell, setDefaultShell] = useState(appSettings.defaultShell || 'auto');

  // Safety & Tools state
  const [defaultPermMode, setDefaultPermMode] = useState<PermissionMode>(
    (['ask', 'auto-edit', 'full-auto'].includes(appSettings.defaultPermissionMode || '')
      ? appSettings.defaultPermissionMode
      : 'auto-edit') as PermissionMode
  );
  const [maxToolSteps, setMaxToolSteps] = useState(appSettings.maxToolSteps || '12');
  const [shellTimeoutSec, setShellTimeoutSec] = useState(appSettings.shellTimeoutSec || '25');
  const [blockedCommands, setBlockedCommands] = useState(
    appSettings.blockedCommands || 'rm -rf /\ngit push --force\nsudo '
  );
  const [githubToken, setGithubToken] = useState(appSettings.githubToken || '');

  // Agents editor state
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [agName, setAgName] = useState('');
  const [agKind, setAgKind] = useState<'cli' | 'acp' | 'api'>('cli');
  const [agLogo, setAgLogo] = useState('opencode');
  const [agCmd, setAgCmd] = useState('');
  const [agArgs, setAgArgs] = useState('');
  const [agPromptFlag, setAgPromptFlag] = useState('');
  const [agBaseUrl, setAgBaseUrl] = useState('');
  const [agApiKey, setAgApiKey] = useState('');
  const [agModel, setAgModel] = useState('');
  const [agCaps, setAgCaps] = useState<AgentCapabilities>({ ...DEFAULT_CAPABILITIES });
  const [fetchedModels, setFetchedModels] = useState<ModelOption[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);

  // System info state
  const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    setDefaultAgentId(appSettings.defaultAgentId || 'claude-cli');
    if (['low', 'medium', 'high', 'max'].includes(appSettings.defaultReasoningEffort || '')) {
      setDefaultEffort(appSettings.defaultReasoningEffort as ReasoningEffort);
    }
    setDefaultViewMode(appSettings.defaultViewMode === 'cli' ? 'cli' : 'chat');
    setDefaultIncludeDiff(appSettings.defaultIncludeDiff !== 'false');
    setGlobalSystemPrompt(appSettings.globalSystemPrompt || '');
    setAutoWorktree(appSettings.autoCreateWorktree === 'true');
    setDefaultShell(appSettings.defaultShell || 'auto');
    if (['ask', 'auto-edit', 'full-auto'].includes(appSettings.defaultPermissionMode || '')) {
      setDefaultPermMode(appSettings.defaultPermissionMode as PermissionMode);
    }
    setMaxToolSteps(appSettings.maxToolSteps || '12');
    setShellTimeoutSec(appSettings.shellTimeoutSec || '25');
    if (appSettings.blockedCommands !== undefined) setBlockedCommands(appSettings.blockedCommands);
    if (appSettings.githubToken !== undefined) setGithubToken(appSettings.githubToken);
  }, [appSettings]);

  const loadSystemInfo = async () => {
    try {
      setSysInfo(await api.getSystemInfo());
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (tab === 'system') loadSystemInfo();
  }, [tab]);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg((cur) => (cur === msg ? '' : cur)), 4000);
  };

  const savePatch = async (patch: Record<string, string>, label: string) => {
    setSaving(true);
    try {
      await onSaveAppSettings(patch);
      flash(label);
    } finally {
      setSaving(false);
    }
  };

  const startEditAgent = (a: AgentConfig) => {
    setEditingAgentId(a.id);
    setAgName(a.name);
    setAgKind(a.kind);
    setAgLogo(a.logo);
    setAgCmd(a.command);
    setAgArgs(a.args.join(' '));
    setAgPromptFlag(a.promptFlag);
    setAgBaseUrl(a.baseUrl);
    setAgApiKey(a.apiKey);
    setAgModel(a.model);
    setAgCaps({ ...DEFAULT_CAPABILITIES, ...(a.capabilities || {}) });
    setFetchedModels([]);
  };

  const resetAgentForm = () => {
    setEditingAgentId(null);
    setAgName('');
    setAgKind('cli');
    setAgLogo('opencode');
    setAgCmd('');
    setAgArgs('');
    setAgPromptFlag('');
    setAgBaseUrl('');
    setAgApiKey('');
    setAgModel('');
    setAgCaps({ ...DEFAULT_CAPABILITIES });
    setFetchedModels([]);
  };

  const toggleLearning = async (patch: Partial<LearningSettings>) => {
    await api.saveLearningSettings(patch);
    await onRefreshAll();
    flash('Pengaturan Auto-Learning tersimpan.');
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const data = await api.exportSystemBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `switchboard-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flash('Backup konfigurasi berhasil diunduh (tanpa secret/token).');
    } finally {
      setExporting(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: 'general', label: 'General', icon: <Sliders size={13} /> },
    { id: 'agents', label: 'Agents', icon: <Cpu size={13} /> },
    { id: 'workspaces', label: 'Workspaces', icon: <FolderOpen size={13} /> },
    { id: 'safety', label: 'Safety & Tools', icon: <Shield size={13} /> },
    { id: 'learning', label: 'Learning', icon: <Brain size={13} /> },
    { id: 'system', label: 'System', icon: <HardDrive size={13} /> },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-[820px] mx-auto flex flex-col gap-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[18px] font-semibold tracking-[-0.02em]">Settings</h1>
            <p className="text-[12.5px] text-[#8E8E8E] mt-0.5">
              Konfigurasi lengkap Switchboard — preferensi default, agent, workspace, keamanan, learning, dan daemon lokal.
            </p>
          </div>
          {tab === 'agents' && (
            <button
              type="button"
              onClick={async () => {
                await onRefreshAll();
                flash('Scan ulang binary CLI selesai.');
              }}
              className="h-[32px] px-3 rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[12.5px] inline-flex items-center gap-1.5"
            >
              <RefreshCw size={13} /> Scan CLI
            </button>
          )}
        </div>

        {/* Sub-tabs */}
        <div
          role="tablist"
          className="inline-flex flex-wrap gap-1 p-1 rounded-[10px] bg-[#0A0A0A] border border-[#161616] w-fit"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`h-[30px] px-3 rounded-[7px] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                tab === t.id ? 'bg-[#1A1A1A] text-[#ECECEC]' : 'text-[#7A7A7A] hover:text-[#ECECEC]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {statusMsg && (
          <div className="px-3.5 py-2 rounded-[8px] bg-[#0D0D0D] border border-[#242424] text-[12.5px] text-[#ECECEC] flex items-center gap-2">
            <Check size={13} className="text-[#ECECEC]" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* TAB 1: GENERAL */}
        {tab === 'general' && (
          <div className="flex flex-col gap-4">
            <section className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-4">
              <div className="text-[13.5px] font-semibold">Default Sesi Baru</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11.5px] text-[#8E8E8E]">Default Agent</span>
                  <select
                    value={defaultAgentId}
                    onChange={(e) => setDefaultAgentId(e.target.value)}
                    className={inputCls}
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.kind.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[11.5px] text-[#8E8E8E]">Default Reasoning Effort</span>
                  <select
                    value={defaultEffort}
                    onChange={(e) => setDefaultEffort(e.target.value as ReasoningEffort)}
                    className={inputCls}
                  >
                    <option value="low">Low (Cepat)</option>
                    <option value="medium">Medium (Seimbang)</option>
                    <option value="high">High (Mendalam)</option>
                    <option value="max">Max (Maksimal)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[11.5px] text-[#8E8E8E]">Mode Tampilan Default</span>
                  <select
                    value={defaultViewMode}
                    onChange={(e) => setDefaultViewMode(e.target.value as 'chat' | 'cli')}
                    className={inputCls}
                  >
                    <option value="chat">Chat Timeline</option>
                    <option value="cli">CLI Output</option>
                  </select>
                </label>
              </div>

              <div className="pt-1 border-t border-[#161616]">
                <ToggleRow
                  title="Otomatis sertakan @diff Git"
                  desc="Lampirkan ringkasan perubahan Git workspace saat mengirim prompt."
                  checked={defaultIncludeDiff}
                  onChange={setDefaultIncludeDiff}
                />
              </div>
            </section>

            <section className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-3">
              <div>
                <div className="text-[13.5px] font-semibold">Global System Instructions</div>
                <p className="text-[12px] text-[#7A7A7A] mt-0.5">
                  Instruksi tambahan ini otomatis disuntikkan ke semua agent (CLI maupun API) di setiap sesi.
                </p>
              </div>
              <textarea
                rows={4}
                className={`${inputCls} font-mono text-[12px]`}
                value={globalSystemPrompt}
                onChange={(e) => setGlobalSystemPrompt(e.target.value)}
                placeholder="Contoh: Jawab ringkas dalam Bahasa Indonesia, ikuti konvensi TypeScript strict, jangan tambah komentar yang tidak perlu."
              />
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onResetLayout();
                    flash('Lebar sidebar & Workbench dikembalikan ke default.');
                  }}
                  className="h-[34px] px-3 rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[12px] text-[#CCCCCC] inline-flex items-center gap-1.5"
                >
                  <RotateCcw size={13} /> Reset Layout Panel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    savePatch(
                      {
                        defaultAgentId,
                        defaultReasoningEffort: defaultEffort,
                        defaultViewMode,
                        defaultIncludeDiff: String(defaultIncludeDiff),
                        globalSystemPrompt,
                      },
                      'Pengaturan General tersimpan.'
                    )
                  }
                  className="h-[34px] px-4 rounded-[7px] bg-[#EDEDED] text-black text-[12.5px] font-semibold disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
                </button>
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: AGENTS */}
        {tab === 'agents' && (
          <section className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-[13.5px] font-semibold">Agents (Local CLI &amp; API)</span>
              {editingAgentId && (
                <button type="button" onClick={resetAgentForm} className="text-[12px] text-[#8E8E8E] hover:text-[#ECECEC]">
                  + Buat Agent Custom Baru
                </button>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              {agents.map((a) => (
                <div
                  key={a.id}
                  className="px-3 py-2.5 rounded-[8px] bg-black border border-[#161616] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AgentLogo logo={a.logo} size={16} />
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#ECECEC]">{a.name}</div>
                      <div className="font-mono text-[11px] text-[#555555] truncate">
                        {a.kind === 'api'
                          ? `${a.model || 'model'} · ${a.baseUrl}`
                          : a.detection?.installed
                            ? `${a.detection.resolvedPath}`
                            : `command: ${a.command} (belum terpasang)`}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditAgent(a)}
                      className="px-2.5 py-1 rounded-[6px] bg-[#141414] border border-[#1F1F1F] text-[12px] text-[#ECECEC] hover:bg-[#1A1A1A]"
                    >
                      Atur
                    </button>
                    {!a.isBuiltin && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteAgent(a.id);
                          await onRefreshAll();
                          flash(`Agent ${a.name} dihapus.`);
                        }}
                        className="p-1.5 rounded-[6px] text-[#555555] hover:text-[#ECECEC]"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!agName.trim()) return;
                await api.saveAgent({
                  id: editingAgentId || undefined,
                  name: agName,
                  kind: agKind,
                  logo: agLogo,
                  command: agCmd,
                  args: agArgs.trim() ? agArgs.trim().split(/\s+/) : [],
                  promptFlag: agPromptFlag,
                  baseUrl: agBaseUrl,
                  apiKey: agApiKey,
                  model: agModel,
                  capabilities: agCaps,
                });
                resetAgentForm();
                await onRefreshAll();
                flash('Konfigurasi agent tersimpan.');
              }}
              className="pt-3 border-t border-[#161616] flex flex-col gap-3"
            >
              <div className="text-[12.5px] font-medium text-[#8E8E8E]">
                {editingAgentId ? `Edit Agent: ${agName}` : 'Tambah Agent Custom (CLI / ACP / OpenAI-Compatible API)'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  className={inputCls}
                  value={agName}
                  onChange={(e) => setAgName(e.target.value)}
                  placeholder="Nama agent"
                />
                <div className="flex gap-1 bg-black p-1 rounded-[7px] border border-[#1F1F1F]">
                  {(['cli', 'acp', 'api'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setAgKind(k)}
                      className={`flex-1 rounded-[5px] text-[12px] font-medium uppercase ${
                        agKind === k ? 'bg-[#141414] text-[#ECECEC]' : 'text-[#8E8E8E]'
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
                <select value={agLogo} onChange={(e) => setAgLogo(e.target.value)} className={inputCls}>
                  <option value="claude">Logo: Claude</option>
                  <option value="commandcode">Logo: Command Code</option>
                  <option value="codex">Logo: Codex / OpenAI</option>
                  <option value="gemini">Logo: Gemini</option>
                  <option value="opencode">Logo: OpenCode / CLI</option>
                  <option value="ollama">Logo: Ollama</option>
                  <option value="openrouter">Logo: OpenRouter</option>
                </select>
              </div>

              {agKind === 'api' ? (
                <div className="flex flex-col gap-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      className={`${inputCls} font-mono`}
                      value={agBaseUrl}
                      onChange={(e) => setAgBaseUrl(e.target.value)}
                      placeholder="Base URL (https://.../v1)"
                    />
                    <input
                      type="password"
                      className={`${inputCls} font-mono`}
                      value={agApiKey}
                      onChange={(e) => setAgApiKey(e.target.value)}
                      placeholder="API Key (opsional untuk Ollama)"
                    />
                    <div className="flex gap-1.5">
                      <input
                        className={`${inputCls} font-mono flex-1`}
                        value={agModel}
                        onChange={(e) => setAgModel(e.target.value)}
                        placeholder="Model ID"
                      />
                      {editingAgentId && (
                        <button
                          type="button"
                          disabled={loadingModels}
                          onClick={async () => {
                            setLoadingModels(true);
                            try {
                              const res = await api.fetchAgentModels(editingAgentId);
                              setFetchedModels(res.models);
                              flash(
                                res.error
                                  ? `Gagal memuat model: ${res.error}`
                                  : `Terbaca ${res.models.length} model dari ${agName}.`
                              );
                            } finally {
                              setLoadingModels(false);
                            }
                          }}
                          className="px-2.5 rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[11.5px] text-[#ECECEC] whitespace-nowrap"
                        >
                          {loadingModels ? '...' : 'Muat Model'}
                        </button>
                      )}
                    </div>
                  </div>
                  {fetchedModels.length > 0 && (
                    <select
                      value={agModel}
                      onChange={(e) => setAgModel(e.target.value)}
                      className={`${inputCls} font-mono text-[12px]`}
                    >
                      <option value="">-- Pilih dari {fetchedModels.length} model tersedia --</option>
                      {fetchedModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    className={`${inputCls} font-mono`}
                    value={agCmd}
                    onChange={(e) => setAgCmd(e.target.value)}
                    placeholder="Command / path (misal: claude, cmd)"
                  />
                  <input
                    className={`${inputCls} font-mono`}
                    value={agArgs}
                    onChange={(e) => setAgArgs(e.target.value)}
                    placeholder="Args default (misal: --print)"
                  />
                  <input
                    className={`${inputCls} font-mono`}
                    value={agPromptFlag}
                    onChange={(e) => setAgPromptFlag(e.target.value)}
                    placeholder="Prompt flag (opsional, misal: -p)"
                  />
                </div>
              )}

              <div className="p-3 rounded-[8px] bg-black border border-[#161616] flex flex-col gap-2">
                <div className="text-[11.5px] font-medium text-[#8E8E8E]">Capabilities Agent</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(
                    [
                      ['readFiles', 'Read Files'],
                      ['editFiles', 'Edit Files'],
                      ['runShell', 'Run Shell'],
                      ['webFetch', 'Web Fetch'],
                      ['mcpTools', 'MCP Tools'],
                      ['vision', 'Vision / Gambar'],
                    ] as [keyof AgentCapabilities, string][]
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 text-[12px] text-[#CCCCCC] cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={agCaps[key]}
                        onChange={(e) => setAgCaps((prev) => ({ ...prev, [key]: e.target.checked }))}
                        className="accent-[#EDEDED]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                {editingAgentId && (
                  <button
                    type="button"
                    onClick={resetAgentForm}
                    className="h-[34px] px-3 rounded-[7px] bg-[#141414] border border-[#1F1F1F] text-[12.5px] text-[#8E8E8E]"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="submit"
                  className="h-[34px] px-4 rounded-[7px] bg-[#EDEDED] text-black text-[13px] font-semibold"
                >
                  Simpan Agent
                </button>
              </div>
            </form>
          </section>
        )}

        {/* TAB 3: WORKSPACES & GIT */}
        {tab === 'workspaces' && (
          <div className="flex flex-col gap-4">
            <section className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-3">
              <div className="text-[13.5px] font-semibold flex items-center gap-2">
                <FolderOpen size={15} className="text-[#8E8E8E]" /> Workspace Lokal
              </div>
              <div className="flex flex-col gap-1.5">
                {workspaces.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onSelectWorkspace(w.id)}
                    className={`px-3 py-2 rounded-[7px] border flex items-center justify-between text-left transition-colors ${
                      w.id === activeWorkspace?.id
                        ? 'bg-[#141414] border-[#2C2C2C] text-[#ECECEC]'
                        : 'bg-black border-[#161616] text-[#8E8E8E] hover:text-[#ECECEC]'
                    }`}
                  >
                    <span className="text-[13px] font-medium">{w.name}</span>
                    <span className="font-mono text-[11.5px] text-[#555555] truncate max-w-[60%]">{w.path}</span>
                  </button>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!wsPath.trim()) return;
                  const created = await api.addWorkspace(wsPath, wsName);
                  setWsPath('');
                  setWsName('');
                  await onRefreshAll();
                  onSelectWorkspace(created.id);
                  flash(`Workspace ${created.name} ditambahkan.`);
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1"
              >
                <input
                  className={`${inputCls} sm:col-span-2 font-mono`}
                  value={wsPath}
                  onChange={(e) => setWsPath(e.target.value)}
                  placeholder="/path/absolut/ke/repo-lokal"
                />
                <button
                  type="submit"
                  className="h-[36px] rounded-[7px] bg-[#EDEDED] text-black text-[12.5px] font-semibold"
                >
                  Tambah Workspace
                </button>
              </form>
            </section>

            <section className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-3">
              <div className="text-[13.5px] font-semibold">Git Worktree &amp; Terminal</div>
              <div className="grid grid-cols-1 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11.5px] text-[#8E8E8E]">Shell Terminal PTY (berlaku saat tab Terminal dibuka ulang)</span>
                  <input
                    className={`${inputCls} font-mono`}
                    value={defaultShell}
                    onChange={(e) => setDefaultShell(e.target.value)}
                    placeholder="auto, /bin/bash, atau /bin/zsh"
                  />
                </label>
              </div>
              <ToggleRow
                title="Auto Git Worktree untuk sesi baru"
                desc="Setiap Sesi baru otomatis dibuatkan branch + worktree terisolasi (khusus repo Git)."
                checked={autoWorktree}
                onChange={setAutoWorktree}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    savePatch(
                      {
                        defaultShell,
                        autoCreateWorktree: String(autoWorktree),
                      },
                      'Preferensi Workspace & Git tersimpan.'
                    )
                  }
                  className="h-[34px] px-4 rounded-[7px] bg-[#EDEDED] text-black text-[12.5px] font-semibold disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Preferensi'}
                </button>
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: SAFETY & TOOLS */}
        {tab === 'safety' && (
          <section className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-4">
            <div>
              <div className="text-[13.5px] font-semibold">Permissions, Batas Eksekusi &amp; Integrasi</div>
              <p className="text-[12px] text-[#7A7A7A] mt-0.5">
                Atur kebijakan persetujuan tool, batas loop agentic, command terlarang, dan token GitHub untuk import.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[11.5px] text-[#8E8E8E]">Default Mode Izin</span>
                <select
                  value={defaultPermMode}
                  onChange={(e) => setDefaultPermMode(e.target.value as PermissionMode)}
                  className={inputCls}
                >
                  <option value="ask">Tanya dulu (Ask)</option>
                  <option value="auto-edit">Auto-edit (Tanya shell)</option>
                  <option value="full-auto">Full auto</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[11.5px] text-[#8E8E8E]">Max Tool Steps / Run (2–30)</span>
                <input
                  type="number"
                  min={2}
                  max={30}
                  className={`${inputCls} font-mono`}
                  value={maxToolSteps}
                  onChange={(e) => setMaxToolSteps(e.target.value)}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[11.5px] text-[#8E8E8E]">Timeout Shell (detik, 5–300)</span>
                <input
                  type="number"
                  min={5}
                  max={300}
                  className={`${inputCls} font-mono`}
                  value={shellTimeoutSec}
                  onChange={(e) => setShellTimeoutSec(e.target.value)}
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[11.5px] text-[#8E8E8E]">
                Blokir Pola Command Shell (1 pola per baris — otomatis ditolak oleh agentic tool loop)
              </span>
              <textarea
                rows={4}
                className={`${inputCls} font-mono text-[12px]`}
                value={blockedCommands}
                onChange={(e) => setBlockedCommands(e.target.value)}
                placeholder={'rm -rf /\ngit push --force\nsudo '}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[11.5px] text-[#8E8E8E]">
                GitHub Personal Access Token (opsional — menghindari rate-limit saat import Skills &amp; MCP dari GitHub)
              </span>
              <input
                type="password"
                className={`${inputCls} font-mono`}
                value={githubToken}
                onChange={(e) => setGithubToken(e.target.value)}
                placeholder="ghp_... (tersimpan lokal di SQLite & dimask di API)"
              />
            </label>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  savePatch(
                    {
                      defaultPermissionMode: defaultPermMode,
                      maxToolSteps: String(Math.min(30, Math.max(2, Number(maxToolSteps) || 12))),
                      shellTimeoutSec: String(Math.min(300, Math.max(5, Number(shellTimeoutSec) || 25))),
                      blockedCommands,
                      githubToken,
                    },
                    'Pengaturan Safety & Tools tersimpan.'
                  )
                }
                className="h-[34px] px-4 rounded-[7px] bg-[#EDEDED] text-black text-[12.5px] font-semibold disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Keamanan'}
              </button>
            </div>
          </section>
        )}

        {/* TAB 5: LEARNING */}
        {tab === 'learning' && (
          <section className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-3">
            <div>
              <div className="text-[13.5px] font-semibold">Auto-Memory &amp; Auto-Skill Learning Loop</div>
              <p className="text-[12px] text-[#7A7A7A] mt-0.5">
                Ekstrak otomatis preferensi teknis ke Memory dan workflow reusable ke Skill setelah sesi selesai.
              </p>
            </div>
            <div>
              <ToggleRow
                title="Auto-Memory"
                desc="Deteksi fakta proyek, keputusan arsitektur, dan preferensi user dari percakapan."
                checked={learningSettings.autoMemoryEnabled}
                onChange={(v) => toggleLearning({ autoMemoryEnabled: v })}
              />
              <ToggleRow
                title="Auto-Skill"
                desc="Usulkan Skill baru jika sesi berisi prosedur bertahap atau workflow berulang."
                checked={learningSettings.autoSkillEnabled}
                onChange={(v) => toggleLearning({ autoSkillEnabled: v })}
              />
              <ToggleRow
                title="Auto-simpan tanpa review"
                desc="Jika mati, semua temuan masuk antrean review di halaman Memory & Skills terlebih dulu."
                checked={learningSettings.autoSaveLearnings}
                onChange={(v) => toggleLearning({ autoSaveLearnings: v })}
              />
            </div>
            <div className="pt-2 border-t border-[#161616] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] text-[#8E8E8E]">
                Saran pending saat ini:{' '}
                <strong className="text-[#ECECEC] font-mono">{pendingLearningsCount}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateSection('memory')}
                  className="h-[30px] px-3 rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[12px] text-[#ECECEC]"
                >
                  Buka Memory
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateSection('skills')}
                  className="h-[30px] px-3 rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[12px] text-[#ECECEC]"
                >
                  Buka Skills (Customize)
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 6: SYSTEM & DATA */}
        {tab === 'system' && (
          <div className="flex flex-col gap-4">
            <section className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="text-[13.5px] font-semibold">Daemon Lokal &amp; Storage</div>
                <button
                  type="button"
                  onClick={loadSystemInfo}
                  className="h-[28px] px-2.5 rounded-[6px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[11.5px] inline-flex items-center gap-1.5 text-[#CCCCCC]"
                >
                  <RefreshCw size={12} /> Refresh
                </button>
              </div>

              {sysInfo ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      ['Versi', `v${sysInfo.version}`],
                      ['Runtime', sysInfo.nodeVersion],
                      ['Port Daemon', `:${sysInfo.port}`],
                      ['Uptime', formatUptime(sysInfo.uptimeSec)],
                    ].map(([k, v]) => (
                      <div key={k} className="p-2.5 rounded-[8px] bg-black border border-[#161616]">
                        <div className="text-[10.5px] text-[#666666] uppercase tracking-wider">{k}</div>
                        <div className="font-mono text-[12.5px] text-[#ECECEC] mt-0.5">{v}</div>
                      </div>
                    ))}
                  </div>

                  <div className="p-3 rounded-[8px] bg-black border border-[#161616] flex flex-col gap-1 text-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#7A7A7A]">Database SQLite</span>
                      <span className="font-mono text-[11.5px] text-[#CCCCCC]">{formatBytes(sysInfo.dbSizeBytes)}</span>
                    </div>
                    <div className="font-mono text-[11px] text-[#555555] break-all">{sysInfo.dbPath}</div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {(
                      [
                        ['Workspaces', sysInfo.counts.workspaces],
                        ['Sessions', sysInfo.counts.sessions],
                        ['Agents', sysInfo.counts.agents],
                        ['Skills', sysInfo.counts.skills],
                        ['MCP', sysInfo.counts.mcpServers],
                        ['Memories', sysInfo.counts.memories],
                        ['Automations', sysInfo.counts.automations],
                        ['Channels', sysInfo.counts.channels],
                        ['Pending Learn', sysInfo.counts.pendingLearnings],
                      ] as [string, number][]
                    ).map(([label, val]) => (
                      <div key={label} className="p-2 rounded-[7px] bg-black border border-[#161616] text-center">
                        <div className="font-mono text-[14px] font-semibold text-[#ECECEC]">{val}</div>
                        <div className="text-[10.5px] text-[#666666] mt-0.5">{label}</div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-[12.5px] text-[#666666]">Memuat informasi daemon...</div>
              )}
            </section>

            <section className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[13.5px] font-semibold">Backup &amp; Reset UI</div>
                <p className="text-[12px] text-[#7A7A7A] mt-0.5">
                  Ekspor seluruh konfigurasi (Skills, MCP, Memory, Automations, Settings) ke JSON aman tanpa API key/token.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetLayout();
                    flash('Layout panel direset ke default.');
                  }}
                  className="h-[34px] px-3 rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[12.5px] text-[#CCCCCC] inline-flex items-center gap-1.5"
                >
                  <RotateCcw size={13} /> Reset Layout
                </button>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={handleExport}
                  className="h-[34px] px-3.5 rounded-[7px] bg-[#EDEDED] text-black text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download size={13} /> {exporting ? 'Mengekspor...' : 'Export Backup JSON'}
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
