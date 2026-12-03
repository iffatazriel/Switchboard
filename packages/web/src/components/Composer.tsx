import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  ChevronDown,
  Cpu,
  Image as ImageIcon,
  Loader2,
  Plug,
  RefreshCw,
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
  const [openMenu, setOpenMenu] = useState<'agent' | 'model' | 'effort' | 'mcp' | 'skills' | null>(null);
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
  const activeModelLabel = modelOverride || currentAgent?.model || 'default';
  const filteredModels = modelFilter.trim()
    ? models.filter(
        (m) =>
          m.id.toLowerCase().includes(modelFilter.toLowerCase()) ||
          m.name.toLowerCase().includes(modelFilter.toLowerCase())
      )
    : models;

  return (
    <div className="px-6 pt-2.5 pb-4 bg-black shrink-0">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!running && prompt.trim()) onSubmit();
        }}
        className="max-w-[680px] mx-auto bg-[#0D0D0D] border border-[#1F1F1F] focus-within:border-[#2C2C2C] rounded-[14px] px-3.5 pt-3 pb-2.5 flex flex-col gap-2.5 transition-colors relative"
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
                  className="h-14 w-14 rounded-[8px] object-cover border border-[#1F1F1F]"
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
          placeholder="Kasih instruksi ke agent... (/skill, @file, paste gambar, Enter kirim)"
          className="w-full bg-transparent border-none resize-none outline-none text-[14px] leading-relaxed text-[#ECECEC] placeholder:text-[#555555] min-h-[44px]"
        />

        <div ref={menuWrapRef} className="flex items-center justify-between gap-2 flex-wrap relative">
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Custom Agent Picker */}
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'agent' ? null : 'agent'))}
              aria-haspopup="listbox"
              aria-expanded={openMenu === 'agent'}
              className="h-[30px] pl-2 pr-2.5 rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] hover:border-[#2C2C2C] inline-flex items-center gap-2 text-[12.5px] font-medium text-[#ECECEC] transition-colors"
            >
              <AgentLogo logo={currentAgent?.logo} size={15} />
              <span>{currentAgent?.name || 'Pilih Agent'}</span>
              <ChevronDown size={12} className="text-[#555555]" />
            </button>

            {/* Model Picker (Auto-fetched from API / Curated CLI) */}
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'model' ? null : 'model'))}
              title="Pilih model dari API/CLI"
              className="h-[30px] px-2.5 rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[12px] font-mono text-[#CCCCCC] inline-flex items-center gap-1.5 max-w-[165px]"
            >
              <Cpu size={12} className="text-[#8E8E8E] shrink-0" />
              <span className="truncate">{activeModelLabel}</span>
            </button>

            {/* Reasoning Effort Variant (low / medium / high / max) */}
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'effort' ? null : 'effort'))}
              title="Ubah reasoning effort (low / medium / high / max)"
              className="h-[30px] px-2.5 rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] text-[12px] text-[#ECECEC] inline-flex items-center gap-1.5 capitalize"
            >
              <Sliders size={11} className="text-[#8E8E8E]" />
              <span>{reasoningEffort}</span>
            </button>

            {/* Skills Popover */}
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'skills' ? null : 'skills'))}
              className={`h-[30px] px-2 rounded-[7px] border text-[12px] inline-flex items-center gap-1 transition-colors ${
                activeSkillCount > 0
                  ? 'bg-[#141414] border-[#1F1F1F] text-[#ECECEC]'
                  : 'border-transparent text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC]'
              }`}
            >
              <BookOpen size={12} />
              <span>{activeSkillCount > 0 ? activeSkillCount : 'Skills'}</span>
            </button>

            {/* MCP Popover */}
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'mcp' ? null : 'mcp'))}
              className={`h-[30px] px-2 rounded-[7px] border text-[12px] inline-flex items-center gap-1 transition-colors ${
                activeMcpCount > 0
                  ? 'bg-[#141414] border-[#1F1F1F] text-[#ECECEC]'
                  : 'border-transparent text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC]'
              }`}
            >
              <Plug size={12} />
              <span>{activeMcpCount > 0 ? activeMcpCount : 'MCP'}</span>
            </button>

            {/* Permission Mode */}
            <button
              type="button"
              onClick={onCyclePermission}
              className="h-[30px] px-2 rounded-[7px] border border-transparent hover:bg-[#141414] text-[12px] text-[#8E8E8E] hover:text-[#ECECEC] transition-colors"
            >
              {PERM_LABELS[permissionMode]}
            </button>

            {/* @diff toggle */}
            <button
              type="button"
              onClick={onToggleDiff}
              className={`h-[30px] px-2 rounded-[7px] border text-[12px] font-mono transition-colors ${
                includeDiff
                  ? 'bg-[#141414] border-[#1F1F1F] text-[#ECECEC]'
                  : 'border-transparent text-[#555555] hover:text-[#ECECEC]'
              }`}
            >
              @diff
            </button>

            {/* Image upload button */}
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
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Lampirkan gambar"
              title="Lampirkan / paste gambar"
              className="w-[30px] h-[30px] rounded-[7px] grid place-items-center text-[#8E8E8E] hover:text-[#ECECEC] hover:bg-[#141414]"
            >
              <ImageIcon size={14} />
            </button>
          </div>

          {/* Send or Stop Button */}
          {running ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Hentikan agent"
              title="Hentikan proses agent"
              className="w-[30px] h-[30px] rounded-full bg-[#EDEDED] text-black grid place-items-center hover:opacity-85 transition-opacity"
            >
              <Square size={11} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!prompt.trim()}
              aria-label="Kirim instruksi"
              className="w-[30px] h-[30px] rounded-full bg-[#EDEDED] text-black grid place-items-center hover:opacity-85 disabled:opacity-30 transition-opacity"
            >
              <ArrowUp size={15} strokeWidth={2.4} />
            </button>
          )}

          {/* Popover: Agent Picker */}
          {openMenu === 'agent' && (
            <div
              role="listbox"
              aria-label="Pilih agent"
              className="absolute bottom-[calc(100%+10px)] left-0 w-[272px] bg-[#0B0B0B] border border-[#2C2C2C] rounded-[10px] p-1.5 z-50 shadow-[0_14px_36px_rgba(0,0,0,0.8)]"
            >
              <div className="px-2 py-1 text-[10.5px] font-medium uppercase tracking-wider text-[#555555]">
                Local CLI / ACP (Prioritas)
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
                    {a.detection?.installed ? a.kind.toUpperCase() : 'not found'}
                  </span>
                </button>
              ))}
              <div className="px-2 pt-2 pb-1 text-[10.5px] font-medium uppercase tracking-wider text-[#555555]">
                API Adapters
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
          )}

          {/* Popover: Model Picker */}
          {openMenu === 'model' && (
            <div className="absolute bottom-[calc(100%+10px)] left-0 w-[320px] bg-[#0B0B0B] border border-[#2C2C2C] rounded-[10px] p-2 z-50 shadow-[0_14px_36px_rgba(0,0,0,0.8)] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[11px] font-medium text-[#8E8E8E]">
                  Model ({currentAgent?.name})
                </span>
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
              <div className="max-h-[220px] overflow-y-auto flex flex-col gap-0.5">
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
                    Tidak ada daftar model. Pastikan API key &amp; Base URL sudah diisi di Settings.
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

          {/* Popover: Reasoning Effort */}
          {openMenu === 'effort' && (
            <div className="absolute bottom-[calc(100%+10px)] left-0 w-[220px] bg-[#0B0B0B] border border-[#2C2C2C] rounded-[10px] p-1.5 z-50 shadow-[0_14px_36px_rgba(0,0,0,0.8)]">
              <div className="px-2 py-1 text-[10.5px] text-[#555555]">Reasoning Effort / Variant</div>
              {EFFORT_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    onSelectEffort(lvl);
                    setOpenMenu(null);
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-[7px] flex items-center justify-between text-[12.5px] capitalize transition-colors ${
                    reasoningEffort === lvl
                      ? 'bg-[#141414] text-[#ECECEC] font-semibold'
                      : 'text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC]'
                  }`}
                >
                  <span>{lvl}</span>
                  <span className="text-[10.5px] text-[#555555]">
                    {lvl === 'low' ? 'cepat' : lvl === 'medium' ? 'seimbang' : lvl === 'high' ? 'dalam' : 'maksimal'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Popover: MCP Toggle */}
          {openMenu === 'mcp' && (
            <div className="absolute bottom-[calc(100%+10px)] left-0 w-[276px] bg-[#0B0B0B] border border-[#2C2C2C] rounded-[10px] p-2 z-50 shadow-[0_14px_36px_rgba(0,0,0,0.8)]">
              <div className="px-2 pb-1.5 text-[11px] font-medium text-[#555555]">MCP Servers untuk sesi ini</div>
              {mcpServers.length === 0 ? (
                <div className="px-2 py-2 text-[12px] text-[#8E8E8E]">
                  Belum ada MCP server. Tambah di menu sidebar <strong>MCP Servers</strong>.
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  {mcpServers.map((m) => {
                    const on = activeMcpIds.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="px-2 py-1.5 rounded-[7px] hover:bg-[#141414] flex items-center justify-between gap-2 cursor-pointer text-[12.5px]"
                      >
                        <span className="truncate text-[#ECECEC]">{m.name}</span>
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => onToggleMcp(m.id)}
                          className="accent-[#EDEDED]"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Popover: Skills Toggle */}
          {openMenu === 'skills' && (
            <div className="absolute bottom-[calc(100%+10px)] left-0 w-[276px] bg-[#0B0B0B] border border-[#2C2C2C] rounded-[10px] p-2 z-50 shadow-[0_14px_36px_rgba(0,0,0,0.8)]">
              <div className="px-2 pb-1.5 text-[11px] font-medium text-[#555555]">Skills aktif di sesi ini</div>
              {skills.length === 0 ? (
                <div className="px-2 py-2 text-[12px] text-[#8E8E8E]">
                  Belum ada skill tersimpan. Buat di menu sidebar <strong>Skills</strong>.
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  {skills.map((s) => {
                    const on = activeSkillIds.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className="px-2 py-1.5 rounded-[7px] hover:bg-[#141414] flex items-center justify-between gap-2 cursor-pointer text-[12.5px]"
                      >
                        <span className="min-w-0">
                          <span className="font-mono text-[11.5px] text-[#8E8E8E] mr-1.5">/{s.slug}</span>
                          <span className="text-[#ECECEC] truncate">{s.name}</span>
                        </span>
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => onToggleSkill(s.id)}
                          className="accent-[#EDEDED]"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </form>
    </div>
  );
};
