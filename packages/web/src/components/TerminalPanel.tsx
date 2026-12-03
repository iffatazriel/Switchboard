import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, RotateCcw, SquareTerminal, X } from 'lucide-react';
import { api } from '../api';
import type { AgentConfig } from '../types';
import { AgentLogo } from './AgentLogo';
import { XtermTerminal, type TermStatus } from './XtermTerminal';

interface TermTab {
  id: string;
  label: string;
  agentId?: string;
  logo?: string;
}

interface TerminalPanelProps {
  workspaceId?: string;
  sessionId: string | null;
}

const DEFAULT_TABS: TermTab[] = [{ id: 'shell', label: 'Shell' }];

function loadActive(key: string, tabs: TermTab[]): string {
  const saved = localStorage.getItem(`${key}:active`);
  return tabs.some((t) => t.id === saved) ? (saved as string) : tabs[0].id;
}

function loadTabs(key: string): TermTab[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as TermTab[]) : null;
    return parsed && parsed.length ? parsed : DEFAULT_TABS;
  } catch {
    return DEFAULT_TABS;
  }
}

export const TerminalPanel: React.FC<TerminalPanelProps> = (props) => (
  <TerminalTabs key={props.sessionId || props.workspaceId || 'default'} {...props} />
);

const TerminalTabs: React.FC<TerminalPanelProps> = ({ workspaceId, sessionId }) => {
  const scope = sessionId || workspaceId || 'default';
  const storageKey = `switchboard:terms:${scope}`;
  const [tabs, setTabs] = useState<TermTab[]>(() => loadTabs(storageKey));
  const [activeId, setActiveId] = useState<string>(() => loadActive(storageKey, loadTabs(storageKey)));
  const [statuses, setStatuses] = useState<Record<string, TermStatus>>({});
  const [connectKeys, setConnectKeys] = useState<Record<string, number>>({});
  const [agents, setAgents] = useState<AgentConfig[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(tabs));
      localStorage.setItem(`${storageKey}:active`, activeId);
    } catch {
      // storage full or disabled
    }
  }, [storageKey, tabs, activeId]);

  useEffect(() => {
    api
      .listAgents()
      .then((list) => setAgents(list.filter((a) => a.kind !== 'api' && a.enabled)))
      .catch(() => setAgents([]));
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const termIdOf = (tab: TermTab) => `${scope}:${tab.id}`;

  const addTab = (agent?: AgentConfig) => {
    const id = `${agent ? agent.id : 'shell'}-${Date.now().toString(36)}`;
    const shellCount = tabs.filter((t) => !t.agentId).length;
    const tab: TermTab = agent
      ? { id, label: agent.name, agentId: agent.id, logo: agent.logo }
      : { id, label: shellCount ? `Shell ${shellCount + 1}` : 'Shell' };
    setTabs((prev) => [...prev, tab]);
    setActiveId(id);
    setMenuOpen(false);
  };

  const closeTab = (tab: TermTab) => {
    void api.killTerminal(termIdOf(tab)).catch(() => {});
    setTabs((prev) => {
      const next = prev.filter((t) => t.id !== tab.id);
      const final = next.length ? next : [{ id: `shell-${Date.now().toString(36)}`, label: 'Shell' }];
      if (activeId === tab.id) setActiveId(final[Math.max(0, prev.findIndex((t) => t.id === tab.id) - 1)]?.id || final[0].id);
      return final;
    });
  };

  const restartTab = async (tab: TermTab) => {
    await api.killTerminal(termIdOf(tab)).catch(() => {});
    setConnectKeys((prev) => ({ ...prev, [tab.id]: (prev[tab.id] || 0) + 1 }));
  };

  const active = useMemo(() => tabs.find((t) => t.id === activeId) || tabs[0], [tabs, activeId]);
  const activeStatus = statuses[active?.id || ''] || 'connecting';

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-black">
      <div className="h-[34px] px-1.5 border-b border-[#161616] flex items-center gap-1">
        <div className="flex items-center gap-0.5 min-w-0 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = tab.id === active?.id;
            const st = statuses[tab.id];
            return (
              <div
                key={tab.id}
                className={`group h-[26px] pl-2 pr-1 rounded-[6px] flex items-center gap-1.5 text-[11.5px] shrink-0 cursor-pointer transition-colors ${
                  isActive ? 'bg-[#141414] text-[#ECECEC]' : 'text-[#7A7A7A] hover:text-[#CFCFCF] hover:bg-[#0C0C0C]'
                }`}
                onClick={() => setActiveId(tab.id)}
                title={tab.agentId ? `${tab.label} (interaktif)` : tab.label}
              >
                {tab.logo ? <AgentLogo logo={tab.logo} size={12} /> : <SquareTerminal size={12} className="shrink-0" />}
                <span className="max-w-[110px] truncate">{tab.label}</span>
                {(st === 'exited' || st === 'closed') && <span className="w-1.5 h-1.5 rounded-full bg-[#444444]" />}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab);
                  }}
                  className="p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-[#222222] text-[#8E8E8E]"
                  title="Tutup terminal"
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}
        </div>

        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="h-[26px] w-[26px] grid place-items-center rounded-[6px] text-[#8E8E8E] hover:text-[#ECECEC] hover:bg-[#141414]"
            title="Terminal baru"
          >
            <Plus size={13} />
          </button>
          {menuOpen && (
            <div className="absolute left-0 top-[30px] z-30 w-[220px] rounded-[10px] bg-[#0B0B0B] border border-[#1F1F1F] shadow-2xl p-1">
              <button
                type="button"
                onClick={() => addTab()}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[7px] text-[12px] text-[#DADADA] hover:bg-[#161616]"
              >
                <SquareTerminal size={13} />
                <span>Shell baru</span>
              </button>
              <div className="px-2 pt-2 pb-1 font-mono text-[9.5px] tracking-[0.12em] uppercase text-[#555555]">
                Agent interaktif
              </div>
              {agents.map((agent) => {
                const installed = agent.detection?.installed !== false;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    disabled={!installed}
                    onClick={() => addTab(agent)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[7px] text-[12px] text-[#DADADA] hover:bg-[#161616] disabled:opacity-40 disabled:hover:bg-transparent"
                    title={installed ? `Jalankan ${agent.command} di worktree sesi ini` : `${agent.command} belum terpasang`}
                  >
                    <AgentLogo logo={agent.logo} size={13} />
                    <span className="flex-1 text-left truncate">{agent.name}</span>
                    {!installed && <span className="font-mono text-[9.5px] text-[#555555]">belum ada</span>}
                  </button>
                );
              })}
              {agents.length === 0 && <div className="px-2 py-1.5 text-[11.5px] text-[#555555]">Belum ada agent CLI.</div>}
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-1.5 shrink-0 pr-1">
          <span className="font-mono text-[10px] text-[#555555]">
            {activeStatus === 'connected'
              ? 'live'
              : activeStatus === 'connecting'
                ? 'menghubungkan'
                : activeStatus === 'exited'
                  ? 'selesai'
                  : 'terputus'}
          </span>
          {active && (
            <button
              type="button"
              onClick={() => void restartTab(active)}
              className="p-1 rounded text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC]"
              title="Restart terminal ini"
            >
              <RotateCcw size={12} />
            </button>
          )}
        </div>
      </div>

      <div className="relative flex-1 min-h-0">
        {tabs.map((tab) => (
          <XtermTerminal
            key={`${scope}:${tab.id}`}
            termId={termIdOf(tab)}
            workspaceId={workspaceId}
            sessionId={sessionId}
            agentId={tab.agentId}
            active={tab.id === active?.id}
            connectKey={connectKeys[tab.id] || 0}
            onStatus={(st) => setStatuses((prev) => (prev[tab.id] === st ? prev : { ...prev, [tab.id]: st }))}
          />
        ))}
      </div>
    </div>
  );
};
