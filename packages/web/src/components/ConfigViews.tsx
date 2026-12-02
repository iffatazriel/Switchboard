import React, { useState } from 'react';
import { ExternalLink, FolderOpen, GitBranch, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../api';
import {
  DEFAULT_CAPABILITIES,
  type ActiveSection,
  type AgentCapabilities,
  type AgentConfig,
  type McpServer,
  type MemoryEntry,
  type ModelOption,
  type Skill,
  type Workspace,
} from '../types';
import { AgentLogo } from './AgentLogo';

interface ConfigViewsProps {
  section: Exclude<ActiveSection, 'session'>;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  onSelectWorkspace: (id: string) => void;
  agents: AgentConfig[];
  skills: Skill[];
  mcpServers: McpServer[];
  memories: MemoryEntry[];
  onRefreshAll: () => Promise<void>;
}

const inputCls =
  'w-full bg-black border border-[#1F1F1F] focus:border-[#2C2C2C] focus:outline-none rounded-[7px] px-3 py-2 text-[13px] text-[#ECECEC] placeholder:text-[#555555]';

export const ConfigViews: React.FC<ConfigViewsProps> = ({
  section,
  workspaces,
  activeWorkspace,
  onSelectWorkspace,
  agents,
  skills,
  mcpServers,
  memories,
  onRefreshAll,
}) => {
  // Skills form + GitHub import
  const [editingSkillId, setEditingSkillId] = useState<string | null>(null);
  const [skillSlug, setSkillSlug] = useState('');
  const [skillName, setSkillName] = useState('');
  const [skillDesc, setSkillDesc] = useState('');
  const [skillContent, setSkillContent] = useState('');
  const [skillSourceRepo, setSkillSourceRepo] = useState('');
  const [skillGhUrl, setSkillGhUrl] = useState('');
  const [skillImporting, setSkillImporting] = useState(false);
  const [skillFeedback, setSkillFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // MCP form + GitHub import
  const [editingMcpId, setEditingMcpId] = useState<string | null>(null);
  const [mcpName, setMcpName] = useState('');
  const [mcpTransport, setMcpTransport] = useState<'stdio' | 'sse'>('stdio');
  const [mcpCmd, setMcpCmd] = useState('');
  const [mcpArgs, setMcpArgs] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpEnvText, setMcpEnvText] = useState('');
  const [mcpSourceRepo, setMcpSourceRepo] = useState('');
  const [mcpGhUrl, setMcpGhUrl] = useState('');
  const [mcpImporting, setMcpImporting] = useState(false);
  const [mcpFeedback, setMcpFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [mcpTestState, setMcpTestState] = useState<
    Record<string, { loading: boolean; ok?: boolean; tools?: string[]; error?: string }>
  >({});

  // Memory form
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [memTitle, setMemTitle] = useState('');
  const [memScope, setMemScope] = useState<'global' | 'workspace'>('workspace');
  const [memTags, setMemTags] = useState('');
  const [memContent, setMemContent] = useState('');

  // Settings: Workspace & Agent form
  const [wsPath, setWsPath] = useState('');
  const [wsName, setWsName] = useState('');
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
  const [statusMsg, setStatusMsg] = useState('');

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

  return (
    <div className="flex-1 overflow-y-auto bg-black px-6 py-7">
      <div className="max-w-[780px] mx-auto flex flex-col gap-6">
        {section === 'skills' && (
          <>
            <div>
              <h1 className="text-[18px] font-semibold tracking-[-0.02em]">Skills &amp; Slash Commands</h1>
              <p className="text-[13px] text-[#8E8E8E] mt-1">
                Import langsung dari link repo GitHub (auto-detect <code>SKILL.md</code>) atau tulis manual, lalu panggil dengan <code>/slug</code> di agent mana saja.
              </p>
            </div>

            {/* GitHub Repo Importer for Skills */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!skillGhUrl.trim() || skillImporting) return;
                setSkillImporting(true);
                setSkillFeedback(null);
                try {
                  const res = await api.importSkillsFromGithub(skillGhUrl.trim());
                  setSkillGhUrl('');
                  setSkillFeedback({
                    ok: true,
                    text: `Berhasil impor ${res.imported} skill dari GitHub: ${res.skills.map((x) => `/${x.slug}`).join(', ')}`,
                  });
                  await onRefreshAll();
                } catch (err) {
                  setSkillFeedback({
                    ok: false,
                    text: err instanceof Error ? err.message : 'Gagal impor skill dari GitHub',
                  });
                } finally {
                  setSkillImporting(false);
                }
              }}
              className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-2.5"
            >
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#ECECEC]">
                <GitBranch size={14} className="text-[#8E8E8E]" />
                <span>Import Skill dari Repo GitHub</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  className={`${inputCls} font-mono flex-1`}
                  value={skillGhUrl}
                  onChange={(e) => setSkillGhUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo atau owner/repo (atau link file SKILL.md)"
                />
                <button
                  type="submit"
                  disabled={skillImporting || !skillGhUrl.trim()}
                  className="h-[38px] px-4 rounded-[7px] bg-[#EDEDED] text-black text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-40 shrink-0"
                >
                  {skillImporting ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  <span>{skillImporting ? 'Mengimpor...' : 'Import GitHub'}</span>
                </button>
              </div>
              {skillFeedback && (
                <div
                  className={`text-[12px] font-mono px-2.5 py-1.5 rounded-[6px] border ${
                    skillFeedback.ok
                      ? 'bg-[#060606] border-[#1F1F1F] text-[#ECECEC]'
                      : 'bg-[#120808] border-[#3A1A1A] text-[#F2A7A7]'
                  }`}
                >
                  {skillFeedback.text}
                </div>
              )}
            </form>

            {/* Manual / Edit Skill Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!skillSlug.trim() || !skillName.trim() || !skillContent.trim()) return;
                await api.saveSkill({
                  id: editingSkillId || undefined,
                  slug: skillSlug,
                  name: skillName,
                  description: skillDesc,
                  content: skillContent,
                  sourceRepo: skillSourceRepo,
                });
                setEditingSkillId(null);
                setSkillSlug('');
                setSkillName('');
                setSkillDesc('');
                setSkillContent('');
                setSkillSourceRepo('');
                await onRefreshAll();
              }}
              className="p-4 rounded-[12px] bg-[#060606] border border-[#161616] flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-[#8E8E8E]">
                  {editingSkillId ? 'Edit Skill' : 'Atau Tulis Skill Manual'}
                </span>
                {editingSkillId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSkillId(null);
                      setSkillSlug('');
                      setSkillName('');
                      setSkillDesc('');
                      setSkillContent('');
                      setSkillSourceRepo('');
                    }}
                    className="text-[12px] text-[#8E8E8E] hover:text-[#ECECEC]"
                  >
                    Batal edit
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  className={inputCls}
                  value={skillSlug}
                  onChange={(e) => setSkillSlug(e.target.value)}
                  placeholder="slug (misal: review-pr)"
                />
                <input
                  className={inputCls}
                  value={skillName}
                  onChange={(e) => setSkillName(e.target.value)}
                  placeholder="Nama skill (misal: Review PR Ketat)"
                />
              </div>
              <input
                className={inputCls}
                value={skillDesc}
                onChange={(e) => setSkillDesc(e.target.value)}
                placeholder="Deskripsi singkat (opsional)"
              />
              <textarea
                rows={4}
                className={`${inputCls} resize-y font-mono text-[12.5px]`}
                value={skillContent}
                onChange={(e) => setSkillContent(e.target.value)}
                placeholder="Tulis instruksi skill yang akan disuntikkan ke agent..."
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="h-[34px] px-4 rounded-[7px] bg-[#141414] border border-[#2C2C2C] text-[#ECECEC] text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#1A1A1A]"
                >
                  <Plus size={14} /> {editingSkillId ? 'Update Skill' : 'Simpan Skill'}
                </button>
              </div>
            </form>

            <div className="flex flex-col gap-2">
              {skills.length === 0 ? (
                <div className="p-8 rounded-[10px] border border-dashed border-[#1F1F1F] text-center text-[13px] text-[#555555]">
                  Belum ada skill tersimpan. Paste link repo GitHub di atas atau buat manual.
                </div>
              ) : (
                skills.map((s) => (
                  <div
                    key={s.id}
                    className={`p-4 rounded-[10px] bg-[#060606] border border-[#161616] flex items-start justify-between gap-4 transition-opacity ${
                      s.enabled ? '' : 'opacity-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[12px] px-1.5 py-0.5 rounded bg-[#141414] border border-[#1F1F1F] text-[#ECECEC]">
                          /{s.slug}
                        </span>
                        <span className="text-[13.5px] font-semibold text-[#ECECEC]">{s.name}</span>
                        {s.sourceRepo && (
                          <a
                            href={s.sourceRepo}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-[#8E8E8E] hover:text-[#ECECEC] px-1.5 py-0.5 rounded bg-[#0D0D0D] border border-[#161616]"
                          >
                            <span>{s.sourceRepo.replace(/^https?:\/\/github\.com\//, '')}</span>
                            <ExternalLink size={10} />
                          </a>
                        )}
                      </div>
                      {s.description && <p className="text-[12.5px] text-[#8E8E8E]">{s.description}</p>}
                      <pre className="text-[12px] font-mono text-[#8E8E8E] whitespace-pre-wrap pt-1 max-h-[160px] overflow-y-auto">
                        {s.content}
                      </pre>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.saveSkill({ ...s, enabled: !s.enabled });
                          await onRefreshAll();
                        }}
                        className="h-[28px] px-2 rounded-[6px] bg-[#0D0D0D] border border-[#1F1F1F] text-[11px] text-[#8E8E8E] hover:text-[#ECECEC]"
                      >
                        {s.enabled ? 'Aktif' : 'Nonaktif'}
                      </button>
                      {s.sourceRepo && (
                        <button
                          type="button"
                          title="Sync ulang dari GitHub"
                          onClick={async () => {
                            setSkillImporting(true);
                            try {
                              await api.importSkillsFromGithub(s.sourceRepo);
                              await onRefreshAll();
                            } finally {
                              setSkillImporting(false);
                            }
                          }}
                          className="p-2 rounded-[6px] text-[#555555] hover:text-[#ECECEC] hover:bg-[#141414]"
                        >
                          <RefreshCw size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Edit skill ${s.name}`}
                        onClick={() => {
                          setEditingSkillId(s.id);
                          setSkillSlug(s.slug);
                          setSkillName(s.name);
                          setSkillDesc(s.description);
                          setSkillContent(s.content);
                          setSkillSourceRepo(s.sourceRepo);
                        }}
                        className="p-2 rounded-[6px] text-[#555555] hover:text-[#ECECEC] hover:bg-[#141414]"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteSkill(s.id);
                          await onRefreshAll();
                        }}
                        aria-label={`Hapus skill ${s.name}`}
                        className="p-2 rounded-[6px] text-[#555555] hover:text-[#ECECEC] hover:bg-[#141414]"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {section === 'mcp' && (
          <>
            <div>
              <h1 className="text-[18px] font-semibold tracking-[-0.02em]">MCP Servers</h1>
              <p className="text-[13px] text-[#8E8E8E] mt-1">
                Tempel link repo GitHub MCP server untuk auto-detect konfigurasi (<code>mcpServers</code>, <code>package.json</code>, <code>pyproject.toml</code>), atau tambah manual.
              </p>
            </div>

            {/* GitHub Repo Importer for MCP */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!mcpGhUrl.trim() || mcpImporting) return;
                setMcpImporting(true);
                setMcpFeedback(null);
                try {
                  const res = await api.importMcpFromGithub(mcpGhUrl.trim());
                  setMcpGhUrl('');
                  setMcpFeedback({
                    ok: true,
                    text: `Berhasil impor ${res.imported} MCP (${res.servers.map((s) => s.name).join(', ')}). ${res.notes[0] || ''}`,
                  });
                  await onRefreshAll();
                } catch (err) {
                  setMcpFeedback({
                    ok: false,
                    text: err instanceof Error ? err.message : 'Gagal impor MCP dari GitHub',
                  });
                } finally {
                  setMcpImporting(false);
                }
              }}
              className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-2.5"
            >
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#ECECEC]">
                <GitBranch size={14} className="text-[#8E8E8E]" />
                <span>Import MCP Server dari Repo GitHub</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  className={`${inputCls} font-mono flex-1`}
                  value={mcpGhUrl}
                  onChange={(e) => setMcpGhUrl(e.target.value)}
                  placeholder="https://github.com/owner/mcp-repo (atau subpath /tree/main/src/...)"
                />
                <button
                  type="submit"
                  disabled={mcpImporting || !mcpGhUrl.trim()}
                  className="h-[38px] px-4 rounded-[7px] bg-[#EDEDED] text-black text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-40 shrink-0"
                >
                  {mcpImporting ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  <span>{mcpImporting ? 'Mengimpor...' : 'Import GitHub'}</span>
                </button>
              </div>
              {mcpFeedback && (
                <div
                  className={`text-[12px] font-mono px-2.5 py-1.5 rounded-[6px] border ${
                    mcpFeedback.ok
                      ? 'bg-[#060606] border-[#1F1F1F] text-[#ECECEC]'
                      : 'bg-[#120808] border-[#3A1A1A] text-[#F2A7A7]'
                  }`}
                >
                  {mcpFeedback.text}
                </div>
              )}
            </form>

            {/* Manual / Edit MCP Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!mcpName.trim()) return;
                const envObj: Record<string, string> = {};
                for (const line of mcpEnvText.split(/\r?\n/)) {
                  const idx = line.indexOf('=');
                  if (idx > 0) {
                    envObj[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
                  }
                }
                await api.saveMcp({
                  id: editingMcpId || undefined,
                  name: mcpName,
                  transport: mcpTransport,
                  command: mcpCmd,
                  args: mcpArgs.trim() ? mcpArgs.trim().split(/\s+/) : [],
                  url: mcpUrl,
                  env: envObj,
                  sourceRepo: mcpSourceRepo,
                });
                setEditingMcpId(null);
                setMcpName('');
                setMcpCmd('');
                setMcpArgs('');
                setMcpUrl('');
                setMcpEnvText('');
                setMcpSourceRepo('');
                await onRefreshAll();
              }}
              className="p-4 rounded-[12px] bg-[#060606] border border-[#161616] flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-[#8E8E8E]">
                  {editingMcpId ? 'Edit MCP Server' : 'Atau Tambah MCP Manual'}
                </span>
                {editingMcpId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMcpId(null);
                      setMcpName('');
                      setMcpCmd('');
                      setMcpArgs('');
                      setMcpUrl('');
                      setMcpEnvText('');
                      setMcpSourceRepo('');
                    }}
                    className="text-[12px] text-[#8E8E8E] hover:text-[#ECECEC]"
                  >
                    Batal edit
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  className={inputCls}
                  value={mcpName}
                  onChange={(e) => setMcpName(e.target.value)}
                  placeholder="Nama server (misal: GitHub, Postgres, Context7)"
                />
                <div className="flex gap-1 bg-black p-1 rounded-[7px] border border-[#1F1F1F]">
                  {(['stdio', 'sse'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setMcpTransport(t)}
                      className={`flex-1 rounded-[5px] text-[12.5px] font-medium ${
                        mcpTransport === t ? 'bg-[#141414] text-[#ECECEC]' : 'text-[#8E8E8E]'
                      }`}
                    >
                      {t.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {mcpTransport === 'stdio' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    className={`${inputCls} font-mono`}
                    value={mcpCmd}
                    onChange={(e) => setMcpCmd(e.target.value)}
                    placeholder="Command (misal: npx)"
                  />
                  <input
                    className={`${inputCls} font-mono`}
                    value={mcpArgs}
                    onChange={(e) => setMcpArgs(e.target.value)}
                    placeholder="Args (misal: -y @modelcontextprotocol/server-github)"
                  />
                </div>
              ) : (
                <input
                  className={`${inputCls} font-mono`}
                  value={mcpUrl}
                  onChange={(e) => setMcpUrl(e.target.value)}
                  placeholder="SSE Endpoint URL (misal: http://localhost:8080/sse)"
                />
              )}

              <textarea
                rows={2}
                className={`${inputCls} font-mono text-[12px] resize-y`}
                value={mcpEnvText}
                onChange={(e) => setMcpEnvText(e.target.value)}
                placeholder="Env vars opsional (KEY=VALUE per baris, misal: GITHUB_PERSONAL_ACCESS_TOKEN=ghp_...)"
              />

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="h-[34px] px-4 rounded-[7px] bg-[#141414] border border-[#2C2C2C] text-[#ECECEC] text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#1A1A1A]"
                >
                  <Plus size={14} /> {editingMcpId ? 'Update MCP' : 'Tambah MCP'}
                </button>
              </div>
            </form>

            <div className="flex flex-col gap-2">
              {mcpServers.length === 0 ? (
                <div className="p-8 rounded-[10px] border border-dashed border-[#1F1F1F] text-center text-[13px] text-[#555555]">
                  Belum ada MCP server terpasang. Paste link repo GitHub di atas atau tambah manual.
                </div>
              ) : (
                mcpServers.map((m) => (
                  <div
                    key={m.id}
                    className={`p-4 rounded-[10px] bg-[#060606] border border-[#161616] flex items-center justify-between gap-4 transition-opacity ${
                      m.enabled ? '' : 'opacity-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13.5px] font-semibold text-[#ECECEC]">{m.name}</span>
                        <span className="font-mono text-[10.5px] text-[#8E8E8E] px-1.5 py-0.5 rounded bg-[#141414] border border-[#1F1F1F]">
                          {m.transport}
                        </span>
                        {m.sourceRepo && (
                          <a
                            href={m.sourceRepo}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[11px] text-[#8E8E8E] hover:text-[#ECECEC] px-1.5 py-0.5 rounded bg-[#0D0D0D] border border-[#161616]"
                          >
                            <span>{m.sourceRepo.replace(/^https?:\/\/github\.com\//, '')}</span>
                            <ExternalLink size={10} />
                          </a>
                        )}
                      </div>
                      <div className="font-mono text-[12px] text-[#8E8E8E] mt-1 truncate">
                        {m.transport === 'stdio' ? `${m.command} ${m.args.join(' ')}` : m.url}
                      </div>
                      {Object.keys(m.env || {}).length > 0 && (
                        <div className="font-mono text-[11px] text-[#555555] mt-1">
                          env: {Object.keys(m.env).join(', ')}
                        </div>
                      )}
                      {mcpTestState[m.id] && !mcpTestState[m.id].loading && (
                        <div className="font-mono text-[11px] text-[#8E8E8E] mt-1.5 px-2 py-1 rounded bg-black border border-[#161616]">
                          {mcpTestState[m.id].ok
                            ? `Terhubung · ${mcpTestState[m.id].tools?.length || 0} tools: ${(mcpTestState[m.id].tools || []).slice(0, 6).join(', ') || '(kosong)'}`
                            : `Gagal: ${mcpTestState[m.id].error}`}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={mcpTestState[m.id]?.loading}
                        onClick={async () => {
                          setMcpTestState((prev) => ({ ...prev, [m.id]: { loading: true } }));
                          try {
                            const res = await api.testMcp(m.id);
                            setMcpTestState((prev) => ({
                              ...prev,
                              [m.id]: {
                                loading: false,
                                ok: res.ok,
                                tools: res.tools.map((t) => t.name),
                                error: res.error,
                              },
                            }));
                          } catch (err) {
                            setMcpTestState((prev) => ({
                              ...prev,
                              [m.id]: {
                                loading: false,
                                ok: false,
                                error: err instanceof Error ? err.message : String(err),
                              },
                            }));
                          }
                        }}
                        className="h-[28px] px-2 rounded-[6px] bg-[#0D0D0D] border border-[#1F1F1F] text-[11px] text-[#8E8E8E] hover:text-[#ECECEC] disabled:opacity-40"
                      >
                        {mcpTestState[m.id]?.loading ? 'Tes...' : 'Tes MCP'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.saveMcp({ ...m, enabled: !m.enabled });
                          await onRefreshAll();
                        }}
                        className="h-[28px] px-2 rounded-[6px] bg-[#0D0D0D] border border-[#1F1F1F] text-[11px] text-[#8E8E8E] hover:text-[#ECECEC]"
                      >
                        {m.enabled ? 'Aktif' : 'Nonaktif'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit MCP ${m.name}`}
                        onClick={() => {
                          setEditingMcpId(m.id);
                          setMcpName(m.name);
                          setMcpTransport(m.transport);
                          setMcpCmd(m.command);
                          setMcpArgs(m.args.join(' '));
                          setMcpUrl(m.url);
                          setMcpEnvText(
                            Object.entries(m.env || {})
                              .map(([k, v]) => `${k}=${v}`)
                              .join('\n')
                          );
                          setMcpSourceRepo(m.sourceRepo);
                        }}
                        className="p-2 rounded-[6px] text-[#555555] hover:text-[#ECECEC] hover:bg-[#141414]"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteMcp(m.id);
                          await onRefreshAll();
                        }}
                        aria-label={`Hapus MCP ${m.name}`}
                        className="p-2 rounded-[6px] text-[#555555] hover:text-[#ECECEC] hover:bg-[#141414]"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {section === 'memory' && (
          <>
            <div>
              <h1 className="text-[18px] font-semibold tracking-[-0.02em]">Memory</h1>
              <p className="text-[13px] text-[#8E8E8E] mt-1">
                Aturan proyek, preferensi gaya kode, dan catatan arsitektur yang otomatis ikut disuntikkan ke semua agent dan terbawa saat handoff.
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!memTitle.trim() || !memContent.trim()) return;
                await api.saveMemory({
                  id: editingMemId || undefined,
                  title: memTitle,
                  scope: memScope,
                  workspaceId: memScope === 'workspace' ? activeWorkspace?.id || null : null,
                  tags: memTags,
                  content: memContent,
                });
                setEditingMemId(null);
                setMemTitle('');
                setMemTags('');
                setMemContent('');
                await onRefreshAll();
              }}
              className="p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] flex flex-col gap-3"
            >
              {editingMemId && (
                <div className="flex items-center justify-between text-[12px] text-[#8E8E8E]">
                  <span>Edit catatan memory</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMemId(null);
                      setMemTitle('');
                      setMemTags('');
                      setMemContent('');
                    }}
                    className="hover:text-[#ECECEC]"
                  >
                    Batal
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  className={`${inputCls} sm:col-span-2`}
                  value={memTitle}
                  onChange={(e) => setMemTitle(e.target.value)}
                  placeholder="Judul catatan (misal: Konvensi API & Auth)"
                />
                <div className="flex gap-1 bg-black p-1 rounded-[7px] border border-[#1F1F1F]">
                  {(['workspace', 'global'] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setMemScope(sc)}
                      className={`flex-1 rounded-[5px] text-[12px] font-medium capitalize ${
                        memScope === sc ? 'bg-[#141414] text-[#ECECEC]' : 'text-[#8E8E8E]'
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
              </div>
              <input
                className={inputCls}
                value={memTags}
                onChange={(e) => setMemTags(e.target.value)}
                placeholder="Tags dipisah koma (misal: style, backend)"
              />
              <textarea
                rows={4}
                className={`${inputCls} resize-y`}
                value={memContent}
                onChange={(e) => setMemContent(e.target.value)}
                placeholder="Isi aturan atau konteks yang harus diingat semua agent..."
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="h-[34px] px-4 rounded-[7px] bg-[#EDEDED] text-black text-[13px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
                >
                  <Plus size={14} /> {editingMemId ? 'Update Memory' : 'Simpan Memory'}
                </button>
              </div>
            </form>

            <div className="flex flex-col gap-2">
              {memories.length === 0 ? (
                <div className="p-8 rounded-[10px] border border-dashed border-[#1F1F1F] text-center text-[13px] text-[#555555]">
                  Belum ada catatan memory.
                </div>
              ) : (
                memories.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 rounded-[10px] bg-[#060606] border border-[#161616] flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13.5px] font-semibold text-[#ECECEC]">{m.title}</span>
                        <span className="font-mono text-[10.5px] text-[#8E8E8E] px-1.5 py-0.5 rounded bg-[#141414] border border-[#1F1F1F]">
                          {m.scope}
                        </span>
                        {m.tags && <span className="font-mono text-[11px] text-[#555555]">{m.tags}</span>}
                      </div>
                      <p className="text-[13px] text-[#8E8E8E] whitespace-pre-wrap">{m.content}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Edit memory ${m.title}`}
                        onClick={() => {
                          setEditingMemId(m.id);
                          setMemTitle(m.title);
                          setMemScope(m.scope);
                          setMemTags(m.tags);
                          setMemContent(m.content);
                        }}
                        className="p-2 rounded-[6px] text-[#555555] hover:text-[#ECECEC] hover:bg-[#141414]"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteMemory(m.id);
                          await onRefreshAll();
                        }}
                        aria-label={`Hapus memory ${m.title}`}
                        className="p-2 rounded-[6px] text-[#555555] hover:text-[#ECECEC] hover:bg-[#141414]"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {section === 'settings' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <div>
                <h1 className="text-[18px] font-semibold tracking-[-0.02em]">Settings</h1>
                <p className="text-[13px] text-[#8E8E8E] mt-1">
                  Atur folder workspace lokal, konfigurasi CLI agent di mesin, dan API adapter OpenAI-compatible.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await onRefreshAll();
                  setStatusMsg('Scan ulang binary CLI selesai.');
                }}
                className="h-[32px] px-3 rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[12.5px] inline-flex items-center gap-1.5"
              >
                <RefreshCw size={13} /> Scan CLI
              </button>
            </div>

            {statusMsg && (
              <div className="px-3.5 py-2 rounded-[7px] bg-[#0D0D0D] border border-[#1F1F1F] text-[12.5px] text-[#ECECEC]">
                {statusMsg}
              </div>
            )}

            {/* Workspaces */}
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
                  setStatusMsg(`Workspace ${created.name} ditambahkan.`);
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

            {/* Agents list & editor */}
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

              {/* Agent Edit / Create Form */}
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
                  setStatusMsg('Konfigurasi agent tersimpan.');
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
                  <select
                    value={agLogo}
                    onChange={(e) => setAgLogo(e.target.value)}
                    className={inputCls}
                  >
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
                                setStatusMsg(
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

                {/* Agent Capabilities Toggles */}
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
          </>
        )}
      </div>
    </div>
  );
};
