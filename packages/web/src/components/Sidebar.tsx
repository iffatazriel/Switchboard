import React from 'react';
import {
  BookOpen,
  Brain,
  PanelLeft,
  Plug,
  Plus,
  Search,
  Settings,
  Trash2,
} from 'lucide-react';
import type { ActiveSection, AgentConfig, Session, Workspace } from '../types';
import { AgentLogo } from './AgentLogo';

interface SidebarProps {
  collapsed: boolean;
  width: number;
  isResizing: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  workspace: Workspace | null;
  sessions: Session[];
  activeSessionId: string | null;
  activeSection: ActiveSection;
  agents: AgentConfig[];
  skillsCount: number;
  mcpCount: number;
  memoryCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNewSession: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onSelectSection: (sec: ActiveSection) => void;
  onQuickPickAgent: (agentId: string) => void;
  onOpenLanding: () => void;
  daemonOnline: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  width,
  isResizing,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
  workspace,
  sessions,
  activeSessionId,
  activeSection,
  agents,
  skillsCount,
  mcpCount,
  memoryCount,
  searchQuery,
  onSearchChange,
  onNewSession,
  onSelectSession,
  onDeleteSession,
  onSelectSection,
  onQuickPickAgent,
  onOpenLanding,
  daemonOnline,
}) => {
  const agentMap = new Map(agents.map((a) => [a.id, a]));
  const cliAgents = agents.filter((a) => a.kind !== 'api');
  const apiAgents = agents.filter((a) => a.kind === 'api');

  const filteredSessions = sessions.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return s.title.toLowerCase().includes(q) || s.branch.toLowerCase().includes(q);
  });

  const configItems: { id: ActiveSection; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'skills', label: 'Skills', icon: <BookOpen size={15} />, count: skillsCount },
    { id: 'mcp', label: 'MCP Servers', icon: <Plug size={15} />, count: mcpCount },
    { id: 'memory', label: 'Memory', icon: <Brain size={15} />, count: memoryCount },
    { id: 'settings', label: 'Settings', icon: <Settings size={15} /> },
  ];

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/70 md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Navigasi sesi dan konfigurasi"
        style={{ width: collapsed ? 56 : width }}
        className={[
          'flex flex-col shrink-0 bg-[#060606] border-r border-[#161616] overflow-hidden',
          isResizing ? 'transition-none' : 'transition-[width,transform] duration-150',
          'fixed md:static inset-y-0 left-0 z-40',
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        ].join(' ')}
      >
        {/* Header */}
        <div className={`h-[52px] flex items-center shrink-0 ${collapsed ? 'justify-center px-0' : 'justify-between pl-4 pr-3'}`}>
          {!collapsed && (
            <button
              type="button"
              onClick={onOpenLanding}
              title="Kembali ke Landing Page Switchboard"
              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition-opacity"
            >
              <div className="w-[22px] h-[22px] rounded-[6px] bg-[#0D0D0D] border border-[#242424] grid place-items-center shrink-0">
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                  <rect x="2" y="2.5" width="5" height="5" rx="1.2" stroke="#ECECEC" strokeWidth="1.5" />
                  <rect x="9" y="8.5" width="5" height="5" rx="1.2" fill="#ECECEC" />
                  <path d="M7 5H11.5V8.5M4.5 7.5V11H9" stroke="#8E8E8E" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold tracking-[-0.02em] truncate">Switchboard</div>
              </div>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Lebarkan sidebar' : 'Ciutkan sidebar'}
            aria-expanded={!collapsed}
            className="w-[30px] h-[30px] rounded-[7px] grid place-items-center text-[#8E8E8E] hover:text-[#ECECEC] hover:bg-[#1A1A1A] transition-colors"
          >
            <PanelLeft size={15} />
          </button>
        </div>

        {/* New Session + Search */}
        <div className={collapsed ? 'px-2 pb-2.5 flex flex-col gap-2' : 'px-3 pb-3 flex flex-col gap-2'}>
          <button
            type="button"
            onClick={() => {
              onNewSession();
              onCloseMobile();
            }}
            title="Sesi baru"
            className={[
              'h-[34px] rounded-[7px] bg-[#141414] border border-[#1F1F1F] hover:bg-[#1A1A1A] hover:border-[#2C2C2C] text-[13px] font-medium text-[#ECECEC] flex items-center transition-colors',
              collapsed ? 'justify-center w-[38px] mx-auto px-0' : 'gap-2 px-3',
            ].join(' ')}
          >
            <Plus size={14} />
            {!collapsed && <span>Sesi baru</span>}
          </button>

          {!collapsed && (
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#555555] pointer-events-none" />
              <input
                id="sidebar-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Cari sesi..."
                aria-label="Cari sesi"
                className="w-full h-[32px] bg-black border border-[#161616] focus:border-[#2C2C2C] focus:outline-none rounded-[7px] pl-8 pr-9 text-[12.5px] text-[#ECECEC] placeholder:text-[#555555]"
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-[#555555]">⌘K</span>
            </div>
          )}
        </div>

        {/* Scrollable nav */}
        <div className="flex-1 overflow-y-auto px-2 pb-4 flex flex-col gap-5">
          {/* Sessions */}
          <div className="flex flex-col gap-0.5">
            {!collapsed && (
              <div className="px-2.5 pb-1.5 flex items-center justify-between text-[11px] font-medium text-[#555555]">
                <span>Sesi</span>
                <span className="font-mono text-[10px] truncate max-w-[130px]">{workspace?.name || ''}</span>
              </div>
            )}
            {filteredSessions.length === 0 && !collapsed && (
              <div className="px-2.5 py-2 text-[12px] text-[#555555]">Tidak ada sesi cocok.</div>
            )}
            {filteredSessions.map((s) => {
              const ag = agentMap.get(s.agentId);
              const isActive = activeSection === 'session' && activeSessionId === s.id;
              return (
                <div
                  key={s.id}
                  className={[
                    'group relative flex items-center rounded-[7px] transition-colors',
                    isActive ? 'bg-[#141414] text-[#ECECEC]' : 'text-[#8E8E8E] hover:bg-[#0D0D0D] hover:text-[#ECECEC]',
                  ].join(' ')}
                >
                  {isActive && (
                    <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded bg-[#ECECEC]" aria-hidden="true" />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSession(s.id);
                      onCloseMobile();
                    }}
                    title={s.title}
                    className={`flex-1 min-w-0 min-h-[38px] flex items-center ${collapsed ? 'justify-center py-2' : 'gap-2.5 px-2.5 py-1.5 text-left'}`}
                  >
                    <AgentLogo logo={ag?.logo} size={16} />
                    {!collapsed && (
                      <div className="min-w-0 flex-1">
                        <div className={`text-[13px] truncate ${isActive ? 'font-semibold' : 'font-medium'}`}>{s.title}</div>
                        <div className="font-mono text-[10.5px] text-[#555555] truncate">{s.branch}</div>
                      </div>
                    )}
                  </button>
                  {!collapsed && sessions.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSession(s.id);
                      }}
                      aria-label={`Hapus sesi ${s.title}`}
                      className="opacity-0 group-hover:opacity-100 p-1.5 mr-1 text-[#555555] hover:text-[#ECECEC] rounded transition-opacity"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Local CLI Agents */}
          <div className="flex flex-col gap-0.5">
            {!collapsed && <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[#555555]">Local CLI</div>}
            {cliAgents.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  onQuickPickAgent(a.id);
                  onCloseMobile();
                }}
                title={`${a.name} (${a.detection?.installed ? 'siap' : 'belum terpasang'})`}
                className={`min-h-[34px] rounded-[7px] flex items-center text-[#8E8E8E] hover:bg-[#0D0D0D] hover:text-[#ECECEC] transition-colors ${
                  collapsed ? 'justify-center py-2' : 'gap-2.5 px-2.5 py-1.5 text-left'
                }`}
              >
                <AgentLogo logo={a.logo} size={15} />
                {!collapsed && (
                  <>
                    <span className="flex-1 text-[13px] truncate">{a.name}</span>
                    <span className="font-mono text-[10px] text-[#555555] px-1.5 py-0.5 rounded border border-[#161616]">
                      {a.detection?.installed ? a.kind.toUpperCase() : 'off'}
                    </span>
                  </>
                )}
              </button>
            ))}
          </div>

          {/* API Agents */}
          <div className="flex flex-col gap-0.5">
            {!collapsed && <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[#555555]">API</div>}
            {apiAgents.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  onQuickPickAgent(a.id);
                  onCloseMobile();
                }}
                title={a.name}
                className={`min-h-[34px] rounded-[7px] flex items-center text-[#8E8E8E] hover:bg-[#0D0D0D] hover:text-[#ECECEC] transition-colors ${
                  collapsed ? 'justify-center py-2' : 'gap-2.5 px-2.5 py-1.5 text-left'
                }`}
              >
                <AgentLogo logo={a.logo} size={15} />
                {!collapsed && (
                  <>
                    <span className="flex-1 text-[13px] truncate">{a.name}</span>
                    <span className="font-mono text-[10px] text-[#555555] px-1.5 py-0.5 rounded border border-[#161616]">
                      API
                    </span>
                  </>
                )}
              </button>
            ))}
          </div>

          {/* Konfigurasi: Skills, MCP, Memory, Settings */}
          <div className="flex flex-col gap-0.5">
            {!collapsed && <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[#555555]">Konfigurasi</div>}
            {configItems.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    onCloseMobile();
                  }}
                  title={item.label}
                  className={[
                    'relative min-h-[34px] rounded-[7px] flex items-center transition-colors',
                    collapsed ? 'justify-center py-2' : 'gap-2.5 px-2.5 py-1.5 text-left',
                    active ? 'bg-[#141414] text-[#ECECEC] font-medium' : 'text-[#8E8E8E] hover:bg-[#0D0D0D] hover:text-[#ECECEC]',
                  ].join(' ')}
                >
                  {active && (
                    <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded bg-[#ECECEC]" aria-hidden="true" />
                  )}
                  <span className="shrink-0">{item.icon}</span>
                  {!collapsed && (
                    <>
                      <span className="flex-1 text-[13px]">{item.label}</span>
                      {item.count !== undefined && (
                        <span className="font-mono text-[10.5px] text-[#555555]">{item.count}</span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className={`py-3 border-t border-[#161616] flex items-center text-[12px] text-[#555555] shrink-0 ${collapsed ? 'justify-center px-0' : 'gap-2.5 px-4'}`}>
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${daemonOnline ? 'bg-[#ECECEC]' : 'bg-[#3A3A3A]'}`} />
          {!collapsed && <span>{daemonOnline ? 'Daemon lokal · :4310' : 'Daemon terputus'}</span>}
        </div>
      </aside>
    </>
  );
};
