import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, BookOpen, ChevronDown, Plug } from 'lucide-react';
import type { AgentConfig, McpServer, PermissionMode, Skill } from '../types';
import { AgentLogo } from './AgentLogo';

interface ComposerProps {
  agents: AgentConfig[];
  selectedAgentId: string;
  onSelectAgent: (id: string) => void;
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
  prompt: string;
  onPromptChange: (v: string) => void;
  onSubmit: () => void;
  running: boolean;
}

const PERM_LABELS: Record<PermissionMode, string> = {
  ask: 'Tanya dulu',
  'auto-edit': 'Auto-edit',
  'full-auto': 'Full auto',
};

export const Composer: React.FC<ComposerProps> = ({
  agents,
  selectedAgentId,
  onSelectAgent,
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
  prompt,
  onPromptChange,
  onSubmit,
  running,
}) => {
  const [openMenu, setOpenMenu] = useState<'agent' | 'mcp' | 'skills' | null>(null);
  const [slashIdx, setSlashIdx] = useState(0);
  const menuWrapRef = useRef<HTMLDivElement>(null);

  // Detect active /slash query at end of prompt
  const slashMatch = prompt.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/);
  const slashQuery = slashMatch ? slashMatch[1].toLowerCase() : null;
  const slashCandidates =
    slashQuery !== null
      ? skills
          .filter((s) => s.enabled && (s.slug.includes(slashQuery) || s.name.toLowerCase().includes(slashQuery)))
          .slice(0, 6)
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

  const currentAgent = agents.find((a) => a.id === selectedAgentId) || agents[0];
  const cliAgents = agents.filter((a) => a.kind !== 'api');
  const apiAgents = agents.filter((a) => a.kind === 'api');

  const activeMcpCount = mcpServers.filter((m) => m.enabled && activeMcpIds.includes(m.id)).length;
  const activeSkillCount = skills.filter((s) => s.enabled && activeSkillIds.includes(s.id)).length;

  return (
    <div className="px-6 pt-2.5 pb-4 bg-black shrink-0">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!running && prompt.trim()) onSubmit();
        }}
        className="max-w-[680px] mx-auto bg-[#0D0D0D] border border-[#1F1F1F] focus-within:border-[#2C2C2C] rounded-[14px] px-3.5 pt-3 pb-2.5 flex flex-col gap-2.5 transition-colors relative"
      >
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
                {s.description && <span className="text-[11px] text-[#555555] truncate max-w-[220px]">{s.description}</span>}
              </button>
            ))}
          </div>
        )}
        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => {
            onPromptChange(e.target.value);
            setSlashIdx(0);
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
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (!running && prompt.trim()) onSubmit();
            }
          }}
          placeholder="Kasih instruksi ke agent... (/skill, Enter kirim)"
          className="w-full bg-transparent border-none resize-none outline-none text-[14px] leading-relaxed text-[#ECECEC] placeholder:text-[#555555] min-h-[44px]"
        />

        <div ref={menuWrapRef} className="flex items-center justify-between gap-2 flex-wrap relative">
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Custom Agent Picker with Brand Logos */}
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

            {/* Skills Popover Trigger */}
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'skills' ? null : 'skills'))}
              className={`h-[30px] px-2.5 rounded-[7px] border text-[12px] inline-flex items-center gap-1.5 transition-colors ${
                activeSkillCount > 0
                  ? 'bg-[#141414] border-[#1F1F1F] text-[#ECECEC]'
                  : 'border-transparent text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC]'
              }`}
            >
              <BookOpen size={12} />
              <span>Skills{activeSkillCount > 0 ? ` (${activeSkillCount})` : ''}</span>
            </button>

            {/* MCP Popover Trigger */}
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'mcp' ? null : 'mcp'))}
              className={`h-[30px] px-2.5 rounded-[7px] border text-[12px] inline-flex items-center gap-1.5 transition-colors ${
                activeMcpCount > 0
                  ? 'bg-[#141414] border-[#1F1F1F] text-[#ECECEC]'
                  : 'border-transparent text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC]'
              }`}
            >
              <Plug size={12} />
              <span>MCP{activeMcpCount > 0 ? ` (${activeMcpCount})` : ''}</span>
            </button>

            {/* Permission Mode */}
            <button
              type="button"
              onClick={onCyclePermission}
              className="h-[30px] px-2.5 rounded-[7px] bg-[#141414] border border-[#1F1F1F] text-[12px] text-[#ECECEC] hover:bg-[#1A1A1A] transition-colors"
            >
              {PERM_LABELS[permissionMode]}
            </button>

            {/* @diff toggle */}
            <button
              type="button"
              onClick={onToggleDiff}
              className={`h-[30px] px-2.5 rounded-[7px] border text-[12px] font-mono transition-colors ${
                includeDiff
                  ? 'bg-[#141414] border-[#1F1F1F] text-[#ECECEC]'
                  : 'border-transparent text-[#555555] hover:text-[#ECECEC]'
              }`}
            >
              @diff
            </button>
          </div>

          {/* Send Button */}
          <button
            type="submit"
            disabled={running || !prompt.trim()}
            aria-label="Kirim instruksi"
            className="w-[30px] h-[30px] rounded-full bg-[#EDEDED] text-black grid place-items-center hover:opacity-85 disabled:opacity-30 transition-opacity"
          >
            <ArrowUp size={15} strokeWidth={2.4} />
          </button>

          {/* Popover: Agent Picker */}
          {openMenu === 'agent' && (
            <div
              role="listbox"
              aria-label="Pilih agent"
              className="absolute bottom-[calc(100%+10px)] left-0 w-[264px] bg-[#0B0B0B] border border-[#2C2C2C] rounded-[10px] p-1.5 z-50 shadow-[0_14px_36px_rgba(0,0,0,0.8)]"
            >
              <div className="px-2 py-1 text-[10.5px] font-medium uppercase tracking-wider text-[#555555]">
                Local CLI (Prioritas)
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
