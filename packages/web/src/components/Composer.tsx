import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  GitCompareArrows,
  Image as ImageIcon,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  Shield,
  Sliders,
  Square,
  X,
} from 'lucide-react';
import { api } from '../api';
import type {
  AgentConfig,
  ImageAttachment,
  McpServer,
  ModelOption,
  PermissionMode,
  ReasoningEffort,
  Skill,
} from '../types';
import { AgentLogo } from './AgentLogo';

interface ComposerProps {
  agents: AgentConfig[];
  selectedAgentId: string;
  onSelectAgent: (id: string) => void;
  modelOverride: string;
  onSelectModel: (modelId: string) => void;
  reasoningEffort: ReasoningEffort;
  onSelectEffort: (effort: ReasoningEffort) => void;
  permissionMode: PermissionMode;
  onCyclePermission: () => void;
  includeDiff: boolean;
  onToggleDiff: () => void;
  mcpServers: McpServer[];
  activeMcpIds: string[];
  onToggleMcp: (id: string) => void;
  skills: Skill[];
  activeSkillIds: string[];
  onToggleSkill: (id: string) => void;
  workspaceFiles: string[];
  attachments: ImageAttachment[];
  onAttachmentsChange: (next: ImageAttachment[]) => void;
  prompt: string;
  onPromptChange: (v: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  running: boolean;
}

const PERM_LABELS: Record<PermissionMode, string> = {
  ask: 'Tanya dulu',
  'auto-edit': 'Auto-edit',
  'full-auto': 'Full auto',
};

const EFFORT_LEVELS: ReasoningEffort[] = ['low', 'medium', 'high', 'max'];

export const Composer: React.FC<ComposerProps> = ({
  agents,
  selectedAgentId,
  onSelectAgent,
  modelOverride,
  onSelectModel,
  reasoningEffort,
  onSelectEffort,
  permissionMode,
  onCyclePermission,
  includeDiff,
  onToggleDiff,
  mcpServers,
  activeMcpIds,
  onToggleMcp,
  skills,
  activeSkillIds,
  onToggleSkill,
  workspaceFiles,
  attachments,
  onAttachmentsChange,
  prompt,
  onPromptChange,
  onSubmit,
  onStop,
  running,
}) => {
  const [openMenu, setOpenMenu] = useState<'attach' | 'agent' | 'settings' | null>(null);
  const [agentTab, setAgentTab] = useState<'agent' | 'model'>('agent');
  const [slashIdx, setSlashIdx] = useState(0);
  const [fileIdx, setFileIdx] = useState(0);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState('');
  const [modelFilter, setModelFilter] = useState('');
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];
  const cliAgents = agents.filter((a) => a.kind !== 'api');
  const apiAgents = agents.filter((a) => a.kind === 'api');

  const loadModels = async (agentId: string) => {
    setModelsLoading(true);
    setModelsError('');
    try {
      const res = await api.fetchAgentModels(agentId);
      setModels(res.models);
      if (res.error) setModelsError(res.error);
    } catch (err) {
      setModelsError(err instanceof Error ? err.message : 'Gagal memuat daftar model');
    } finally {
      setModelsLoading(false);
    }
  };

  useEffect(() => {
    if (selectedAgentId) {
      loadModels(selectedAgentId);
    }
  }, [selectedAgentId]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  // /skill autocomplete
  const slashMatch = prompt.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/);
  const slashQuery = slashMatch ? slashMatch[1].toLowerCase() : null;
  const slashCandidates =
    slashQuery !== null
      ? skills
          .filter((s) => s.enabled && (s.slug.includes(slashQuery) || s.name.toLowerCase().includes(slashQuery)))
          .slice(0, 6)
      : [];

  // @file autocomplete
  const atMatch = prompt.match(/(?:^|\s)@([a-zA-Z0-9._/-]*)$/);
  const atQuery = atMatch ? atMatch[1].toLowerCase() : null;
  const fileCandidates =
    atQuery !== null && slashCandidates.length === 0
      ? workspaceFiles.filter((f) => f.toLowerCase().includes(atQuery)).slice(0, 7)
      : [];

  const applySlashSkill = (skill: Skill) => {
    const replaced = prompt.replace(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/, (m) => {
      const lead = m.startsWith(' ') ? ' ' : '';
      return `${lead}/${skill.slug} `;
    });
    onPromptChange(replaced);
    if (!activeSkillIds.includes(skill.id)) {
      onToggleSkill(skill.id);
    }
    setSlashIdx(0);
  };

  const applyFileMention = (filePath: string) => {
    const replaced = prompt.replace(/(?:^|\s)@([a-zA-Z0-9._/-]*)$/, (m) => {
      const lead = m.startsWith(' ') ? ' ' : '';
      return `${lead}@${filePath} `;
    });
    onPromptChange(replaced);
    setFileIdx(0);
  };

  const addImageFiles = async (files: FileList | File[]) => {
    const list = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, Math.max(0, 4 - attachments.length));
    if (list.length === 0) return;

    const loaded = await Promise.all(
      list.map(
        (file) =>
          new Promise<ImageAttachment | null>((resolve) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve(
                typeof reader.result === 'string'
                  ? { name: file.name || 'screenshot.png', mimeType: file.type, dataUrl: reader.result }
                  : null
              );
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(file);
          })
      )
    );
    const valid = loaded.filter((x): x is ImageAttachment => x !== null);
    if (valid.length > 0) {
      onAttachmentsChange([...attachments, ...valid]);
    }
  };

  const activeMcpCount = mcpServers.filter((m) => m.enabled && activeMcpIds.includes(m.id)).length;
  const activeSkillCount = skills.filter((s) => s.enabled && activeSkillIds.includes(s.id)).length;
  const attachedContextCount = activeMcpCount + activeSkillCount;
  const activeModelLabel = modelOverride || currentAgent?.model || 'default';
  const filteredModels = modelFilter.trim()
    ? models.filter(
        (m) =>
          m.id.toLowerCase().includes(modelFilter.toLowerCase()) ||
          m.name.toLowerCase().includes(modelFilter.toLowerCase())
      )
    : models;

  return (
    <div className="px-6 pt-2 pb-4 bg-black shrink-0">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!running && prompt.trim()) onSubmit();
        }}
        className="max-w-[680px] mx-auto bg-[#0C0C0C] border border-[#1E1E1E] focus-within:border-[#2E2E2E] rounded-[16px] px-3.5 pt-3 pb-2.5 flex flex-col gap-2 transition-colors relative"
      >
        {/* /skill autocomplete */}
        {slashCandidates.length > 0 && (
          <div className="absolute bottom-[calc(100%+8px)] left-0 right-0 bg-[#0B0B0B] border border-[#2C2C2C] rounded-[10px] p-1.5 z-50 shadow-[0_14px_36px_rgba(0,0,0,0.8)]">
            <div className="px-2 py-1 text-[10.5px] text-[#555555]">Pilih skill (Enter / klik):</div>
            {slashCandidates.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => applySlashSkill(s)}
                className={`w-full px-2.5 py-1.5 rounded-[7px] flex items-center justify-between gap-2 text-left text-[12.5px] transition-colors ${
                  idx === slashIdx % slashCandidates.length
                    ? 'bg-[#141414] text-[#ECECEC]'
                    : 'text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[11.5px] text-[#ECECEC]">/{s.slug}</span>
                  <span className="truncate">{s.name}</span>
                </span>
                {s.description && (
                  <span className="text-[11px] text-[#555555] truncate max-w-[220px]">{s.description}</span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* @file autocomplete */}
        {fileCandidates.length > 0 && (
          <div className="absolute bottom-[calc(100%+8px)] left-0 right-0 bg-[#0B0B0B] border border-[#2C2C2C] rounded-[10px] p-1.5 z-50 shadow-[0_14px_36px_rgba(0,0,0,0.8)]">
            <div className="px-2 py-1 text-[10.5px] text-[#555555]">Mention file workspace (Enter / klik):</div>
            {fileCandidates.map((fp, idx) => (
              <button
                key={fp}
                type="button"
                onClick={() => applyFileMention(fp)}
                className={`w-full px-2.5 py-1.5 rounded-[7px] font-mono text-left text-[12px] truncate transition-colors ${
                  idx === fileIdx % fileCandidates.length
                    ? 'bg-[#141414] text-[#ECECEC]'
                    : 'text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC]'
                }`}
              >
                @{fp}
              </button>
            ))}
          </div>
        )}

        {/* Attached image thumbnails */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {attachments.map((img, i) => (
              <div key={i} className="relative group">
                <img
                  src={img.dataUrl}
                  alt={img.name}
                  className="h-12 w-12 rounded-[8px] object-cover border border-[#1F1F1F]"
                />
                <button
                  type="button"
                  onClick={() => onAttachmentsChange(attachments.filter((_, idx) => idx !== i))}
                  aria-label="Hapus gambar"
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#EDEDED] text-black grid place-items-center"
                >
                  <X size={10} />
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => {
            onPromptChange(e.target.value);
            setSlashIdx(0);
            setFileIdx(0);
          }}
          onPaste={(e) => {
            const items = e.clipboardData?.files;
            if (items && items.length > 0) {
              const hasImg = Array.from(items).some((f) => f.type.startsWith('image/'));
              if (hasImg) {
                e.preventDefault();
                addImageFiles(items);
              }
            }
          }}
          onKeyDown={(e) => {
            if (slashCandidates.length > 0) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSlashIdx((i) => (i + 1) % slashCandidates.length);
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSlashIdx((i) => (i - 1 + slashCandidates.length) % slashCandidates.length);
                return;
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                applySlashSkill(slashCandidates[slashIdx % slashCandidates.length]);
                return;
              }
            }
            if (fileCandidates.length > 0) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setFileIdx((i) => (i + 1) % fileCandidates.length);
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setFileIdx((i) => (i - 1 + fileCandidates.length) % fileCandidates.length);
                return;
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                applyFileMention(fileCandidates[fileIdx % fileCandidates.length]);
                return;
              }
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (!running && prompt.trim()) onSubmit();
            }
          }}
          placeholder="Kasih instruksi ke agent... (/skill, @file, paste gambar)"
          className="w-full bg-transparent border-none resize-none outline-none text-[14px] leading-relaxed text-[#ECECEC] placeholder:text-[#555555] min-h-[42px]"
        />

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addImageFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Minimal Devin-style Bottom Bar: 3 clean controls left + 1 Send button right */}
        <div ref={menuWrapRef} className="flex items-center justify-between gap-2 relative">
          <div className="flex items-center gap-1 min-w-0">
            {/* 1. + Attach & Context (Image, @diff, Skills, MCP) */}
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'attach' ? null : 'attach'))}
              aria-label="Lampiran & konteks"
              title="Lampirkan gambar, Skills, MCP, dan @diff"
              className={`h-[28px] rounded-full border inline-flex items-center justify-center gap-1 transition-colors shrink-0 ${
                attachedContextCount > 0 ? 'px-2' : 'w-[28px]'
              } ${
                openMenu === 'attach'
                  ? 'bg-[#1A1A1A] border-[#2C2C2C] text-[#ECECEC]'
                  : 'bg-[#141414] border-[#1F1F1F] text-[#8E8E8E] hover:text-[#ECECEC] hover:border-[#2C2C2C]'
              }`}
            >
              <Plus size={14} />
              {attachedContextCount > 0 && (
                <span className="font-mono text-[10.5px] text-[#ECECEC]">{attachedContextCount}</span>
              )}
            </button>

            {/* 2. Agent & Model unified selector */}
            <button
              type="button"
              onClick={() => {
                setOpenMenu((m) => (m === 'agent' ? null : 'agent'));
              }}
              aria-haspopup="listbox"
              aria-expanded={openMenu === 'agent'}
              title={`Agent: ${currentAgent?.name || 'Agent'} · Model: ${activeModelLabel}`}
              className={`h-[28px] px-2 rounded-[8px] inline-flex items-center gap-1.5 text-[12.5px] transition-colors min-w-0 ${
                openMenu === 'agent'
                  ? 'bg-[#171717] text-[#ECECEC]'
                  : 'text-[#CCCCCC] hover:bg-[#141414] hover:text-[#ECECEC]'
              }`}
            >
              <AgentLogo logo={currentAgent?.logo} size={14} />
              <span className="font-medium truncate max-w-[120px]">{currentAgent?.name || 'Agent'}</span>
              {activeModelLabel !== 'default' && (
                <span className="hidden sm:inline font-mono text-[11px] text-[#666666] truncate max-w-[120px]">
                  · {activeModelLabel}
                </span>
              )}
              <ChevronDown size={11} className="text-[#555555] shrink-0" />
            </button>

            {/* 3. Effort & Permission compact selector */}
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'settings' ? null : 'settings'))}
              title={`Effort: ${reasoningEffort} · Izin: ${PERM_LABELS[permissionMode]}`}
              className={`h-[28px] px-2 rounded-[8px] inline-flex items-center gap-1.5 text-[12px] transition-colors shrink-0 ${
                openMenu === 'settings'
                  ? 'bg-[#171717] text-[#ECECEC]'
                  : 'text-[#7A7A7A] hover:bg-[#141414] hover:text-[#ECECEC]'
              }`}
            >
              <Sliders size={12} />
              <span className="capitalize">{reasoningEffort}</span>
            </button>
          </div>

          {/* 4. Send / Stop Button */}
          <div className="shrink-0">
            {running ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Hentikan agent"
                title="Hentikan proses agent"
                className="w-[28px] h-[28px] rounded-full bg-[#EDEDED] text-black grid place-items-center hover:opacity-85 transition-opacity"
              >
                <Square size={10} fill="currentColor" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!prompt.trim()}
                aria-label="Kirim instruksi"
                className="w-[28px] h-[28px] rounded-full bg-[#EDEDED] text-black grid place-items-center hover:opacity-85 disabled:opacity-25 transition-opacity"
              >
                <ArrowUp size={14} strokeWidth={2.4} />
              </button>
            )}
          </div>

          {/* Popover 1: + Attach & Context */}
          {openMenu === 'attach' && (
            <div className="absolute bottom-[calc(100%+10px)] left-0 w-[290px] bg-[#0B0B0B] border border-[#242424] rounded-[12px] p-2 z-50 shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  fileInputRef.current?.click();
                }}
                className="w-full px-2.5 py-2 rounded-[8px] flex items-center gap-2.5 text-[12.5px] text-[#ECECEC] hover:bg-[#141414] transition-colors text-left"
              >
                <ImageIcon size={14} className="text-[#8E8E8E]" />
                <span>Lampirkan gambar / screenshot</span>
              </button>

              <button
                type="button"
                onClick={onToggleDiff}
                className="w-full px-2.5 py-2 rounded-[8px] flex items-center justify-between gap-2 text-[12.5px] text-[#ECECEC] hover:bg-[#141414] transition-colors text-left"
              >
                <span className="flex items-center gap-2.5">
                  <GitCompareArrows size={14} className="text-[#8E8E8E]" />
                  <span>Sertakan Git @diff</span>
                </span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                    includeDiff ? 'bg-[#1F1F1F] text-[#ECECEC]' : 'text-[#555555]'
                  }`}
                >
                  {includeDiff ? 'ON' : 'OFF'}
                </span>
              </button>

              <div className="border-t border-[#161616] pt-1.5">
                <div className="px-2.5 pb-1 flex items-center justify-between text-[10.5px] font-medium uppercase tracking-wider text-[#555555]">
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen size={11} />
                    Skills
                  </span>
                  <span className="font-mono">{activeSkillCount}/{skills.length}</span>
                </div>
                {skills.length === 0 ? (
                  <div className="px-2.5 py-1 text-[11.5px] text-[#555555]">Belum ada skill di sidebar.</div>
                ) : (
                  <div className="max-h-[110px] overflow-y-auto flex flex-col gap-0.5">
                    {skills.map((s) => {
                      const on = activeSkillIds.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onToggleSkill(s.id)}
                          className="w-full px-2.5 py-1.5 rounded-[7px] hover:bg-[#141414] flex items-center justify-between gap-2 text-[12px] text-left"
                        >
                          <span className="truncate text-[#CCCCCC]">
                            <span className="font-mono text-[11px] text-[#666666] mr-1.5">/{s.slug}</span>
                            {s.name}
                          </span>
                          {on && <Check size={12} className="text-[#ECECEC] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="border-t border-[#161616] pt-1.5">
                <div className="px-2.5 pb-1 flex items-center justify-between text-[10.5px] font-medium uppercase tracking-wider text-[#555555]">
                  <span className="inline-flex items-center gap-1.5">
                    <Plug size={11} />
                    MCP Servers
                  </span>
                  <span className="font-mono">{activeMcpCount}/{mcpServers.length}</span>
                </div>
                {mcpServers.length === 0 ? (
                  <div className="px-2.5 py-1 text-[11.5px] text-[#555555]">Belum ada MCP server di sidebar.</div>
                ) : (
                  <div className="max-h-[110px] overflow-y-auto flex flex-col gap-0.5">
                    {mcpServers.map((m) => {
                      const on = activeMcpIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onToggleMcp(m.id)}
                          className="w-full px-2.5 py-1.5 rounded-[7px] hover:bg-[#141414] flex items-center justify-between gap-2 text-[12px] text-left"
                        >
                          <span className="truncate text-[#CCCCCC]">{m.name}</span>
                          {on && <Check size={12} className="text-[#ECECEC] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Popover 2: Unified Agent & Model Picker */}
          {openMenu === 'agent' && (
            <div
              role="listbox"
              aria-label="Pilih agent dan model"
              className="absolute bottom-[calc(100%+10px)] left-0 w-[320px] bg-[#0B0B0B] border border-[#242424] rounded-[12px] p-2 z-50 shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex flex-col gap-2"
            >
              {/* Clean Segmented Tabs: Agent | Model */}
              <div className="grid grid-cols-2 bg-black border border-[#1A1A1A] rounded-[8px] p-0.5 text-[12px]">
                <button
                  type="button"
                  onClick={() => setAgentTab('agent')}
                  className={`py-1 rounded-[6px] font-medium transition-colors ${
                    agentTab === 'agent' ? 'bg-[#161616] text-[#ECECEC]' : 'text-[#666666] hover:text-[#CCCCCC]'
                  }`}
                >
                  Agent
                </button>
                <button
                  type="button"
                  onClick={() => setAgentTab('model')}
                  className={`py-1 rounded-[6px] font-medium transition-colors truncate px-2 ${
                    agentTab === 'model' ? 'bg-[#161616] text-[#ECECEC]' : 'text-[#666666] hover:text-[#CCCCCC]'
                  }`}
                >
                  Model
                </button>
              </div>

              {agentTab === 'agent' ? (
                <div className="max-h-[260px] overflow-y-auto flex flex-col gap-0.5">
                  <div className="px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-[#555555]">
                    Local CLI / ACP
                  </div>
                  {cliAgents.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        onSelectAgent(a.id);
                        setOpenMenu(null);
                      }}
                      className={`w-full px-2 py-1.5 rounded-[7px] flex items-center justify-between text-[12.5px] transition-colors ${
                        a.id === selectedAgentId
                          ? 'bg-[#141414] text-[#ECECEC] font-semibold'
                          : 'text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <AgentLogo logo={a.logo} size={15} />
                        <span className="truncate">{a.name}</span>
                      </span>
                      <span className="font-mono text-[10px] text-[#555555]">
                        {a.detection?.installed ? a.kind.toUpperCase() : 'off'}
                      </span>
                    </button>
                  ))}
                  <div className="px-2 pt-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-[#555555]">
                    API
                  </div>
                  {apiAgents.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        onSelectAgent(a.id);
                        setOpenMenu(null);
                      }}
                      className={`w-full px-2 py-1.5 rounded-[7px] flex items-center justify-between text-[12.5px] transition-colors ${
                        a.id === selectedAgentId
                          ? 'bg-[#141414] text-[#ECECEC] font-semibold'
                          : 'text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <AgentLogo logo={a.logo} size={15} />
                        <span className="truncate">{a.name}</span>
                      </span>
                      <span className="font-mono text-[10px] text-[#555555]">API</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-[11px] text-[#7A7A7A] truncate">{currentAgent?.name}</span>
                    <button
                      type="button"
                      onClick={() => selectedAgentId && loadModels(selectedAgentId)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#8E8E8E] hover:text-[#ECECEC]"
                    >
                      {modelsLoading ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
                      <span>Refresh</span>
                    </button>
                  </div>
                  <input
                    value={modelFilter}
                    onChange={(e) => setModelFilter(e.target.value)}
                    placeholder="Cari model atau ketik custom ID..."
                    className="w-full bg-black border border-[#1F1F1F] rounded-[7px] px-2.5 py-1.5 text-[12px] font-mono text-[#ECECEC] placeholder:text-[#555555] focus:outline-none"
                  />
                  {modelsError && (
                    <div className="text-[11px] font-mono text-[#F2A7A7] px-1 break-words">{modelsError}</div>
                  )}
                  <div className="max-h-[200px] overflow-y-auto flex flex-col gap-0.5">
                    {modelFilter.trim() && !filteredModels.some((m) => m.id === modelFilter.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectModel(modelFilter.trim());
                          setOpenMenu(null);
                        }}
                        className="w-full px-2 py-1.5 rounded-[7px] text-left font-mono text-[12px] text-[#ECECEC] hover:bg-[#141414]"
                      >
                        Pakai custom: {modelFilter.trim()}
                      </button>
                    )}
                    {filteredModels.length === 0 && !modelsLoading ? (
                      <div className="px-2 py-3 text-[12px] text-[#555555]">
                        Tidak ada daftar model. Isi API key &amp; Base URL di Settings.
                      </div>
                    ) : (
                      filteredModels.slice(0, 60).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            onSelectModel(m.id);
                            setOpenMenu(null);
                          }}
                          className={`w-full px-2 py-1.5 rounded-[7px] flex items-center justify-between gap-2 text-left text-[12px] transition-colors ${
                            activeModelLabel === m.id
                              ? 'bg-[#141414] text-[#ECECEC] font-semibold'
                              : 'text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC]'
                          }`}
                        >
                          <span className="font-mono truncate">{m.id}</span>
                          {m.provider && <span className="text-[10px] text-[#555555] shrink-0">{m.provider}</span>}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Popover 3: Effort & Permission Settings */}
          {openMenu === 'settings' && (
            <div className="absolute bottom-[calc(100%+10px)] left-0 w-[256px] bg-[#0B0B0B] border border-[#242424] rounded-[12px] p-2.5 z-50 shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex flex-col gap-2.5">
              <div>
                <div className="px-0.5 pb-1.5 text-[10.5px] font-medium uppercase tracking-wider text-[#555555]">
                  Reasoning Effort
                </div>
                <div className="grid grid-cols-4 gap-1 bg-black border border-[#1A1A1A] rounded-[8px] p-0.5">
                  {EFFORT_LEVELS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onSelectEffort(lvl)}
                      className={`py-1 rounded-[6px] text-[11.5px] capitalize transition-colors ${
                        reasoningEffort === lvl
                          ? 'bg-[#1B1B1B] text-[#ECECEC] font-medium'
                          : 'text-[#666666] hover:text-[#CCCCCC]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-[#161616] pt-2">
                <button
                  type="button"
                  onClick={onCyclePermission}
                  className="w-full px-2 py-1.5 rounded-[8px] hover:bg-[#141414] flex items-center justify-between gap-2 text-[12px] transition-colors"
                >
                  <span className="inline-flex items-center gap-2 text-[#8E8E8E]">
                    <Shield size={13} />
                    <span>Mode izin</span>
                  </span>
                  <span className="font-mono text-[11px] text-[#ECECEC] px-1.5 py-0.5 rounded bg-[#161616]">
                    {PERM_LABELS[permissionMode]}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </form>
    </div>
  );
};
