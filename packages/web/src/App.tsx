import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRightLeft, GitBranch, Menu, PanelRight, Sparkles } from 'lucide-react';
import { api, hasAuthToken, wsUrl } from './api';
import { AgentLogo } from './components/AgentLogo';
import {
  AutomationsView,
  ChannelsView,
  LearningLoopPanel,
} from './components/AutomationsChannelsViews';
import { Composer } from './components/Composer';
import { ConfigViews } from './components/ConfigViews';
import { CUSTOMIZE_LABELS, CustomizeHub } from './components/CustomizeHub';
import { LandingPage } from './components/LandingPage';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { Timeline, type PendingApproval } from './components/Timeline';
import { Workbench } from './components/Workbench';
import type {
  ActiveSection,
  AgentConfig,
  AutomationJob,
  ChannelConfig,
  ImageAttachment,
  LearningSettings,
  LearningSuggestion,
  McpServer,
  MemoryEntry,
  Message,
  PermissionMode,
  PlanItem,
  ReasoningEffort,
  Session,
  Skill,
  ToolStep,
  Workspace,
} from './types';

const PERM_CYCLE: PermissionMode[] = ['ask', 'auto-edit', 'full-auto'];
const DEFAULT_LEFT_WIDTH = 248;
const MIN_LEFT_WIDTH = 180;
const MAX_LEFT_WIDTH = 420;
const DEFAULT_RIGHT_WIDTH = 480;
const MIN_RIGHT_WIDTH = 280;
const MAX_RIGHT_WIDTH = 860;
const MIN_CENTER_WIDTH = 320;

function readStoredNum(key: string, fallback: number, min: number, max: number): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  } catch {
    return fallback;
  }
}

function readStoredBool(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === '1';
  } catch {
    return fallback;
  }
}

type Route = 'landing' | 'changelog' | 'app';

function routeFromPath(): Route {
  const path = window.location.pathname;
  if (path.startsWith('/app')) return 'app';
  if (path.startsWith('/changelog')) return 'changelog';
  return 'landing';
}

export function App() {
  const [route, setRoute] = useState<Route>(routeFromPath);
  const navigate = useCallback((next: Route) => {
    setRoute(next);
    const targetPath = next === 'app' ? '/app' : next === 'changelog' ? '/changelog' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(routeFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const [daemonOnline, setDaemonOnline] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    readStoredBool('switchboard:leftCollapsed', false)
  );
  const [leftWidth, setLeftWidth] = useState(() =>
    readStoredNum('switchboard:leftWidth', DEFAULT_LEFT_WIDTH, MIN_LEFT_WIDTH, MAX_LEFT_WIDTH)
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [wbOpen, setWbOpen] = useState(() => readStoredBool('switchboard:rightOpen', true));
  const [rightWidth, setRightWidth] = useState(() =>
    readStoredNum('switchboard:rightWidth', DEFAULT_RIGHT_WIDTH, MIN_RIGHT_WIDTH, MAX_RIGHT_WIDTH)
  );
  const [resizingSide, setResizingSide] = useState<'left' | 'right' | null>(null);
  const [mobileWbOpen, setMobileWbOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [activeSection, setActiveSection] = useState<ActiveSection>('session');
  const [viewMode, setViewMode] = useState<'chat' | 'cli'>('chat');
  const [searchQuery, setSearchQuery] = useState('');

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [agents, setAgents] = useState<AgentConfig[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [planItems, setPlanItems] = useState<PlanItem[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServer[]>([]);
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [automations, setAutomations] = useState<AutomationJob[]>([]);
  const [channels, setChannels] = useState<ChannelConfig[]>([]);
  const [learningSuggestions, setLearningSuggestions] = useState<LearningSuggestion[]>([]);
  const [learningSettings, setLearningSettings] = useState<LearningSettings>({
    autoMemoryEnabled: true,
    autoSkillEnabled: true,
    autoSaveLearnings: false,
  });
  const [extractingLearn, setExtractingLearn] = useState(false);
  const [appSettings, setAppSettings] = useState<Record<string, string>>({});
  const appSettingsAppliedRef = useRef(false);

  const [prompt, setPrompt] = useState('');
  const [attachments, setAttachments] = useState<ImageAttachment[]>([]);
  const [workspaceFiles, setWorkspaceFiles] = useState<string[]>([]);
  const [includeDiff, setIncludeDiff] = useState(true);
  const [running, setRunning] = useState(false);
  const [wtBusy, setWtBusy] = useState(false);
  const [handoffMenuOpen, setHandoffMenuOpen] = useState(false);
  const handoffRef = useRef<HTMLDivElement>(null);

  const [streaming, setStreaming] = useState<{
    active: boolean;
    agentId: string;
    text: string;
    steps: ToolStep[];
    cliLog: string;
  } | null>(null);
  const [pendingApproval, setPendingApproval] = useState<PendingApproval | null>(null);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null;
  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0] || null;

  const refreshAll = useCallback(async () => {
    try {
      const [wsList, agList, skList, mcpList, autoList, chList, lrnList, lrnSettings, appSett] = await Promise.all([
        api.listWorkspaces(),
        api.listAgents(),
        api.listSkills(),
        api.listMcp(),
        api.listAutomations(),
        api.listChannels(),
        api.listLearningSuggestions(),
        api.getLearningSettings(),
        api.getSettings(),
      ]);
      setDaemonOnline(true);
      setAppSettings(appSett);
      if (!appSettingsAppliedRef.current) {
        appSettingsAppliedRef.current = true;
        if (appSett.defaultViewMode === 'cli' || appSett.defaultViewMode === 'chat') {
          setViewMode(appSett.defaultViewMode);
        }
        if (appSett.defaultIncludeDiff === 'false') setIncludeDiff(false);
      }
      setWorkspaces(wsList);
      setAgents(agList);
      setSkills(skList);
      setMcpServers(mcpList);
      setAutomations(autoList);
      setChannels(chList);
      setLearningSuggestions(lrnList);
      setLearningSettings(lrnSettings);

      const targetWsId = activeWorkspaceId && wsList.some((w) => w.id === activeWorkspaceId)
        ? activeWorkspaceId
        : wsList[0]?.id || null;
      setActiveWorkspaceId(targetWsId);

      if (targetWsId) {
        const [sessList, memList] = await Promise.all([
          api.listSessions(targetWsId),
          api.listMemory(targetWsId),
        ]);
        setSessions(sessList);
        setMemories(memList);
        setActiveSessionId((prev) =>
          prev && sessList.some((s) => s.id === prev) ? prev : sessList[0]?.id || null
        );
      }
    } catch {
      setDaemonOnline(false);
    }
  }, [activeWorkspaceId]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const refreshSessionDetails = useCallback(async (sessId: string | null) => {
    if (!sessId) {
      setMessages([]);
      setPlanItems([]);
      return;
    }
    const [msgs, plans] = await Promise.all([api.listMessages(sessId), api.listPlan(sessId)]);
    setMessages(msgs);
    setPlanItems(plans);
  }, []);

  useEffect(() => {
    refreshSessionDetails(activeSession?.id || null);
  }, [activeSession?.id, refreshSessionDetails]);

  useEffect(() => {
    if (!activeWorkspace) return;
    api
      .listFiles(activeWorkspace.id, activeSession?.id)
      .then((res) => setWorkspaceFiles(res.files))
      .catch(() => setWorkspaceFiles([]));
  }, [activeWorkspace?.id, activeSession?.id, activeSession?.worktreePath]);

  // WebSocket live stream
  useEffect(() => {
    const ws = new WebSocket(wsUrl('/ws'));
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.sessionId !== activeSession?.id) return;
        if (data.type === 'start') {
          setStreaming({ active: true, agentId: data.agentId, text: '', steps: [], cliLog: '' });
        } else if (data.type === 'step') {
          setStreaming((prev) =>
            prev ? { ...prev, steps: [...prev.steps, data.step] } : prev
          );
        } else if (data.type === 'text_delta') {
          setStreaming((prev) => (prev ? { ...prev, text: prev.text + data.delta } : prev));
        } else if (data.type === 'cli_chunk') {
          setStreaming((prev) => (prev ? { ...prev, cliLog: prev.cliLog + data.chunk } : prev));
        } else if (data.type === 'approval_request') {
          setPendingApproval({
            approvalId: data.approvalId,
            toolName: data.toolName,
            summary: data.summary,
            args: data.args,
          });
        } else if (data.type === 'approval_resolved') {
          setPendingApproval((prev) => (prev?.approvalId === data.approvalId ? null : prev));
        } else if (data.type === 'done' || data.type === 'error') {
          setStreaming(null);
          setPendingApproval(null);
        }
      } catch {
        // ignore malformed ws frame
      }
    };
    return () => ws.close();
  }, [activeSession?.id]);

  // Global keyboard shortcuts (Cmd/Ctrl+K search, Escape close menus)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSidebarCollapsed(false);
        window.dispatchEvent(new Event('switchboard:open-search'));
      }
      if (e.key === 'Escape') {
        setHandoffMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (handoffRef.current && !handoffRef.current.contains(e.target as Node)) {
        setHandoffMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onDocClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onDocClick);
    };
  }, []);

  const handleNewSession = async () => {
    if (!activeWorkspace) return;
    let created = await api.createSession(
      activeWorkspace.id,
      appSettings.defaultAgentId || activeSession?.agentId || 'claude-cli'
    );
    if (appSettings.autoCreateWorktree === 'true') {
      try {
        const wt = await api.createWorktree(created.id);
        created = wt.session;
      } catch {
        /* not a git repo or worktree failed: keep plain session */
      }
    }
    setSessions((prev) => [created, ...prev]);
    setActiveSessionId(created.id);
    setActiveSection('session');
  };

  const handleSaveAppSettings = async (patch: Record<string, string>) => {
    const saved = await api.saveSettings(patch);
    setAppSettings(saved);
    if (patch.defaultViewMode === 'cli' || patch.defaultViewMode === 'chat') setViewMode(patch.defaultViewMode);
    if (patch.defaultIncludeDiff !== undefined) setIncludeDiff(patch.defaultIncludeDiff !== 'false');
  };

  const handleResetLayout = () => {
    setLeftWidth(DEFAULT_LEFT_WIDTH);
    setRightWidth(DEFAULT_RIGHT_WIDTH);
    setSidebarCollapsed(false);
    setWbOpen(true);
  };

  const handleDeleteSession = async (id: string) => {
    await api.deleteSession(id);
    await refreshAll();
  };

  const handleSelectAgent = async (agentId: string) => {
    if (!activeSession) return;
    const updated = await api.updateSession(activeSession.id, { agentId, modelOverride: '' });
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleSelectModel = async (modelOverride: string) => {
    if (!activeSession) return;
    const updated = await api.updateSession(activeSession.id, { modelOverride });
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleSelectEffort = async (reasoningEffort: ReasoningEffort) => {
    if (!activeSession) return;
    const updated = await api.updateSession(activeSession.id, { reasoningEffort });
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleCreateWorktree = async () => {
    if (!activeSession || wtBusy) return;
    setWtBusy(true);
    try {
      const res = await api.createWorktree(activeSession.id);
      setSessions((prev) => prev.map((s) => (s.id === res.session.id ? res.session : s)));
    } finally {
      setWtBusy(false);
    }
  };

  const handleStop = async () => {
    if (!activeSession) return;
    await api.stopSession(activeSession.id);
  };

  const handleHandoff = async (toAgentId: string) => {
    if (!activeSession) return;
    setHandoffMenuOpen(false);
    const res = await api.handoff(activeSession.id, toAgentId);
    setSessions((prev) => prev.map((s) => (s.id === res.session.id ? res.session : s)));
    setMessages((prev) => [...prev, res.message]);
  };

  const handleCyclePermission = async () => {
    if (!activeSession) return;
    const next = PERM_CYCLE[(PERM_CYCLE.indexOf(activeSession.permissionMode) + 1) % PERM_CYCLE.length];
    const updated = await api.updateSession(activeSession.id, { permissionMode: next });
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleToggleMcp = async (mcpId: string) => {
    if (!activeSession) return;
    const exists = activeSession.activeMcpIds.includes(mcpId);
    const next = exists
      ? activeSession.activeMcpIds.filter((x) => x !== mcpId)
      : [...activeSession.activeMcpIds, mcpId];
    const updated = await api.updateSession(activeSession.id, { activeMcpIds: next });
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleToggleSkill = async (skillId: string) => {
    if (!activeSession) return;
    const exists = activeSession.activeSkillIds.includes(skillId);
    const next = exists
      ? activeSession.activeSkillIds.filter((x) => x !== skillId)
      : [...activeSession.activeSkillIds, skillId];
    const updated = await api.updateSession(activeSession.id, { activeSkillIds: next });
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleSendPrompt = async (overrideText?: string) => {
    const text = (overrideText ?? prompt).trim();
    if (!activeSession || !text || running) return;
    const currentAttachments = [...attachments];
    setPrompt('');
    setAttachments([]);
    setRunning(true);
    setStreaming({ active: true, agentId: activeSession.agentId, text: '', steps: [], cliLog: '' });
    try {
      const res = await api.runPrompt(activeSession.id, {
        prompt: text,
        agentId: activeSession.agentId,
        includeDiff,
        skillIds: activeSession.activeSkillIds,
        attachments: currentAttachments,
      });
      setSessions((prev) => prev.map((s) => (s.id === res.session.id ? res.session : s)));
      setMessages((prev) => [...prev, res.userMessage, res.agentMessage]);
      api.listLearningSuggestions().then(setLearningSuggestions).catch(() => {});
    } finally {
      setRunning(false);
      setStreaming(null);
    }
  };

  useEffect(() => {
    try {
      window.localStorage.setItem('switchboard:leftCollapsed', sidebarCollapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    try {
      window.localStorage.setItem('switchboard:leftWidth', String(Math.round(leftWidth)));
    } catch {
      // ignore storage errors
    }
  }, [leftWidth]);

  useEffect(() => {
    try {
      window.localStorage.setItem('switchboard:rightOpen', wbOpen ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [wbOpen]);

  useEffect(() => {
    try {
      window.localStorage.setItem('switchboard:rightWidth', String(Math.round(rightWidth)));
    } catch {
      // ignore storage errors
    }
  }, [rightWidth]);

  useEffect(() => {
    if (!resizingSide) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (e: MouseEvent) => {
      const vw = window.innerWidth;
      if (resizingSide === 'left') {
        if (e.clientX < 120) {
          setSidebarCollapsed(true);
          return;
        }
        setSidebarCollapsed(false);
        const reservedRight = wbOpen && activeSection === 'session' ? rightWidth : 0;
        const maxAllowed = Math.max(
          MIN_LEFT_WIDTH,
          Math.min(MAX_LEFT_WIDTH, vw - reservedRight - MIN_CENTER_WIDTH)
        );
        const next = Math.min(maxAllowed, Math.max(MIN_LEFT_WIDTH, e.clientX));
        setLeftWidth(next);
      } else {
        const rawWidth = vw - e.clientX;
        if (rawWidth < 180) {
          setWbOpen(false);
          return;
        }
        setWbOpen(true);
        const reservedLeft = sidebarCollapsed ? 56 : leftWidth;
        const maxAllowed = Math.max(
          MIN_RIGHT_WIDTH,
          Math.min(MAX_RIGHT_WIDTH, vw - reservedLeft - MIN_CENTER_WIDTH)
        );
        const next = Math.min(maxAllowed, Math.max(MIN_RIGHT_WIDTH, rawWidth));
        setRightWidth(next);
      }
    };

    const onUp = () => setResizingSide(null);

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizingSide, wbOpen, activeSection, rightWidth, sidebarCollapsed, leftWidth]);

  if (route !== 'app') {
    return (
      <LandingPage
        view={route === 'changelog' ? 'changelog' : 'home'}
        onNavigate={(v) => navigate(v === 'changelog' ? 'changelog' : 'landing')}
        onLaunchApp={() => navigate('app')}
      />
    );
  }

  // Hosted landing (e.g. Vercel) has no local daemon: explain how to run it instead of a broken workspace
  if (!hasAuthToken()) {
    return (
      <div className="min-h-dvh bg-black text-[#ECECEC] grid place-items-center px-6">
        <div className="max-w-[460px] w-full flex flex-col gap-5 text-center">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Switchboard runs on your machine</h1>
          <p className="text-[13.5px] text-[#8E8E8E] leading-relaxed">
            The workspace talks to a local daemon that drives your coding agents. Start it in any project folder:
          </p>
          <code className="px-4 py-3 rounded-[10px] bg-[#0D0D0D] border border-[#1F1F1F] font-mono text-[13px]">
            npx switchboard-dev
          </code>
          <p className="text-[12px] text-[#555555]">
            It opens <span className="font-mono">http://localhost:4310/app</span> automatically.
          </p>
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="text-[12.5px] text-[#8E8E8E] hover:text-[#ECECEC]"
          >
            &lt;- Back to home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh bg-black text-[#ECECEC] overflow-hidden">
      <Sidebar
        collapsed={sidebarCollapsed}
        width={leftWidth}
        isResizing={resizingSide === 'left'}
        mobileOpen={mobileMenuOpen}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        workspace={activeWorkspace}
        sessions={sessions}
        activeSessionId={activeSession?.id || null}
        activeSection={activeSection}
        agents={agents}
        skillsCount={skills.length}
        mcpCount={mcpServers.length}
        memoryCount={memories.length}
        automationsCount={automations.length}
        channelsCount={channels.length}
        pendingLearningsCount={learningSuggestions.filter((s) => s.status === 'pending').length}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNewSession={handleNewSession}
        onSelectSession={(id) => {
          setActiveSessionId(id);
          setActiveSection('session');
        }}
        onDeleteSession={handleDeleteSession}
        onSelectSection={setActiveSection}
        onQuickPickAgent={(id) => {
          setActiveSection('session');
          handleSelectAgent(id);
        }}
        onOpenLanding={() => navigate('landing')}
        daemonOnline={daemonOnline}
      />

      {/* Left Sidebar Resize Handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Geser lebar sidebar kiri (klik dua kali untuk reset)"
        title="Geser untuk ubah lebar sidebar · Klik 2x untuk reset"
        onMouseDown={(e) => {
          e.preventDefault();
          setResizingSide('left');
        }}
        onDoubleClick={() => {
          setSidebarCollapsed(false);
          setLeftWidth(DEFAULT_LEFT_WIDTH);
        }}
        className="hidden md:flex w-[6px] -mx-[3px] z-20 cursor-col-resize items-center justify-center group shrink-0 select-none"
      >
        <div
          className={`w-[2px] h-full transition-colors ${
            resizingSide === 'left'
              ? 'bg-[#666666]'
              : 'bg-transparent group-hover:bg-[#333333]'
          }`}
        />
      </div>

      {activeSection !== 'session' ? (
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          <header className="h-[52px] px-5 border-b border-[#161616] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka navigasi"
                className="md:hidden w-[30px] h-[30px] rounded-[7px] grid place-items-center text-[#8E8E8E] hover:bg-[#141414]"
              >
                <Menu size={16} />
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('session')}
                className="text-[12.5px] text-[#8E8E8E] hover:text-[#ECECEC] shrink-0"
              >
                &lt;- Sesi
              </button>
              {['customize', 'skills', 'mcp', 'automations', 'channels'].includes(activeSection) && (
                <>
                  <span className="w-px h-4 bg-[#1F1F1F]" aria-hidden="true" />
                  <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] min-w-0">
                    {activeSection === 'customize' ? (
                      <span className="font-semibold text-[#ECECEC]">Customize</span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setActiveSection('customize')}
                          className="text-[#8E8E8E] hover:text-[#ECECEC]"
                        >
                          Customize
                        </button>
                        <span className="text-[#3A3A3A]">/</span>
                        <span className="font-semibold text-[#ECECEC] truncate">
                          {CUSTOMIZE_LABELS[activeSection] || activeSection}
                        </span>
                      </>
                    )}
                  </nav>
                </>
              )}
            </div>
          </header>
          {activeSection === 'customize' ? (
            <CustomizeHub
              counts={{
                skills: skills.length,
                mcp: mcpServers.length,
                automations: automations.length,
                channels: channels.length,
              }}
              onOpen={setActiveSection}
            />
          ) : activeSection === 'automations' ? (
            <AutomationsView
              automations={automations}
              workspaces={workspaces}
              activeWorkspace={activeWorkspace}
              agents={agents}
              channels={channels}
              onRefresh={refreshAll}
            />
          ) : activeSection === 'channels' ? (
            <ChannelsView
              channels={channels}
              workspaces={workspaces}
              activeWorkspace={activeWorkspace}
              agents={agents}
              onRefresh={refreshAll}
            />
          ) : activeSection === 'settings' ? (
            <SettingsView
              workspaces={workspaces}
              activeWorkspace={activeWorkspace}
              onSelectWorkspace={(id) => setActiveWorkspaceId(id)}
              agents={agents}
              appSettings={appSettings}
              learningSettings={learningSettings}
              pendingLearningsCount={learningSuggestions.filter((s) => s.status === 'pending').length}
              onSaveAppSettings={handleSaveAppSettings}
              onResetLayout={handleResetLayout}
              onNavigateSection={setActiveSection}
              onRefreshAll={refreshAll}
            />
          ) : (
            <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
              {(activeSection === 'memory' || activeSection === 'skills') && (
                <div className="px-6 pt-6">
                  <div className="max-w-[780px] mx-auto">
                    <LearningLoopPanel
                      settings={learningSettings}
                      suggestions={learningSuggestions}
                      filterKind={activeSection === 'memory' ? 'memory' : 'skill'}
                      onRefresh={refreshAll}
                    />
                  </div>
                </div>
              )}
              <ConfigViews
                section={activeSection}
                workspaces={workspaces}
                activeWorkspace={activeWorkspace}
                onSelectWorkspace={(id) => setActiveWorkspaceId(id)}
                agents={agents}
                skills={skills}
                mcpServers={mcpServers}
                memories={memories}
                onRefreshAll={refreshAll}
              />
            </div>
          )}
        </main>
      ) : (
        <main className="flex-1 flex min-w-0 min-h-0">
          {/* Center Column */}
          <section className="flex-1 min-w-0 flex flex-col min-h-0 bg-black">
            <header className="h-[52px] px-5 border-b border-[#161616] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Buka sidebar"
                  className="md:hidden w-[30px] h-[30px] rounded-[7px] grid place-items-center text-[#8E8E8E] hover:bg-[#141414]"
                >
                  <Menu size={16} />
                </button>
                {editingTitle && activeSession ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const clean = titleDraft.trim();
                      setEditingTitle(false);
                      if (!clean || clean === activeSession.title) return;
                      const updated = await api.updateSession(activeSession.id, { title: clean });
                      setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
                    }}
                    className="min-w-0"
                  >
                    <input
                      autoFocus
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      onBlur={() => setEditingTitle(false)}
                      className="bg-[#0D0D0D] border border-[#2C2C2C] rounded-[6px] px-2 py-0.5 text-[14px] font-semibold text-[#ECECEC] outline-none w-[220px]"
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    title="Klik untuk ubah judul sesi"
                    onClick={() => {
                      if (!activeSession) return;
                      setTitleDraft(activeSession.title);
                      setEditingTitle(true);
                    }}
                    className="text-[14px] font-semibold tracking-[-0.015em] truncate hover:text-white text-left"
                  >
                    {activeSession?.title || 'Sesi Baru'}
                  </button>
                )}
                {activeSession?.branch && (
                  <button
                    type="button"
                    disabled={wtBusy}
                    onClick={handleCreateWorktree}
                    title={
                      activeSession.worktreePath
                        ? `Worktree aktif: ${activeSession.worktreePath}`
                        : 'Klik untuk buat Git Worktree terisolasi untuk sesi ini'
                    }
                    className={`hidden sm:inline-flex items-center gap-1.5 font-mono text-[11px] px-2 py-0.5 rounded-[5px] border shrink-0 transition-colors ${
                      activeSession.worktreePath
                        ? 'bg-[#141414] border-[#2C2C2C] text-[#ECECEC]'
                        : 'bg-[#0D0D0D] border-[#161616] text-[#8E8E8E] hover:text-[#ECECEC] hover:border-[#2C2C2C]'
                    }`}
                  >
                    <GitBranch size={11} />
                    <span>{wtBusy ? 'membuat worktree...' : activeSession.branch}</span>
                    {activeSession.worktreePath && <span className="text-[9.5px] text-[#8E8E8E]">WT</span>}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Chat / CLI toggle */}
                <div className="inline-flex bg-[#0D0D0D] border border-[#161616] rounded-[7px] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('chat')}
                    className={`px-2.5 py-1 rounded-[5px] text-[12px] font-medium transition-colors ${
                      viewMode === 'chat' ? 'bg-[#141414] text-[#ECECEC]' : 'text-[#8E8E8E] hover:text-[#ECECEC]'
                    }`}
                  >
                    Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('cli')}
                    className={`px-2.5 py-1 rounded-[5px] text-[12px] font-medium transition-colors ${
                      viewMode === 'cli' ? 'bg-[#141414] text-[#ECECEC]' : 'text-[#8E8E8E] hover:text-[#ECECEC]'
                    }`}
                  >
                    CLI
                  </button>
                </div>

                {/* Manual Auto-Memory / Auto-Skill Extraction */}
                {activeSession && messages.length >= 2 && (
                  <button
                    type="button"
                    disabled={extractingLearn}
                    onClick={async () => {
                      setExtractingLearn(true);
                      try {
                        await api.extractSessionLearnings(activeSession.id);
                        await refreshAll();
                        setActiveSection('memory');
                      } finally {
                        setExtractingLearn(false);
                      }
                    }}
                    title="Ekstrak Auto-Memory & Auto-Skill dari sesi ini"
                    className="h-[30px] px-2 rounded-[7px] text-[#8E8E8E] hover:text-[#ECECEC] hover:bg-[#141414] inline-flex items-center gap-1.5 text-[12px] transition-colors disabled:opacity-40"
                  >
                    <Sparkles size={13} />
                    <span className="hidden xl:inline">{extractingLearn ? 'Ekstrak...' : 'Pelajari'}</span>
                  </button>
                )}

                {/* Handoff Dropdown */}
                <div ref={handoffRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setHandoffMenuOpen((o) => !o)}
                    className="h-[30px] px-2.5 rounded-[7px] bg-[#0D0D0D] border border-[#1F1F1F] hover:bg-[#141414] hover:border-[#2C2C2C] text-[12.5px] font-medium text-[#ECECEC] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <ArrowRightLeft size={12} className="text-[#8E8E8E]" />
                    <span>Oper agent</span>
                  </button>
                  {handoffMenuOpen && (
                    <div className="absolute right-0 top-[calc(100%+6px)] w-[228px] bg-[#0B0B0B] border border-[#2C2C2C] rounded-[10px] p-1.5 z-50 shadow-[0_14px_36px_rgba(0,0,0,0.8)]">
                      <div className="px-2 py-1 text-[10.5px] text-[#555555]">Oper konteks sesi ke:</div>
                      {agents
                        .filter((a) => a.id !== activeSession?.agentId)
                        .map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => handleHandoff(a.id)}
                            className="w-full px-2 py-1.5 rounded-[7px] flex items-center gap-2 text-[12.5px] text-[#8E8E8E] hover:bg-[#141414] hover:text-[#ECECEC] text-left"
                          >
                            <AgentLogo logo={a.logo} size={15} />
                            <span className="truncate">{a.name}</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (window.innerWidth < 1024) {
                      setMobileWbOpen((o) => !o);
                    } else {
                      setWbOpen((o) => !o);
                    }
                  }}
                  aria-label="Buka atau tutup Workbench"
                  className="grid w-[30px] h-[30px] rounded-[7px] place-items-center text-[#8E8E8E] hover:text-[#ECECEC] hover:bg-[#141414]"
                >
                  <PanelRight size={16} />
                </button>
              </div>
            </header>

            <Timeline
              messages={messages}
              agents={agents}
              viewMode={viewMode}
              streaming={streaming}
              pendingApproval={pendingApproval}
              onResolveApproval={async (approvalId, approved) => {
                setPendingApproval(null);
                await api.resolveApproval(approvalId, approved);
              }}
              onQuickPrompt={(text) => handleSendPrompt(text)}
            />

            <Composer
              agents={agents}
              selectedAgentId={activeSession?.agentId || 'claude-cli'}
              onSelectAgent={handleSelectAgent}
              modelOverride={activeSession?.modelOverride || ''}
              onSelectModel={handleSelectModel}
              reasoningEffort={activeSession?.reasoningEffort || 'medium'}
              onSelectEffort={handleSelectEffort}
              permissionMode={activeSession?.permissionMode || 'auto-edit'}
              onCyclePermission={handleCyclePermission}
              includeDiff={includeDiff}
              onToggleDiff={() => setIncludeDiff((v) => !v)}
              mcpServers={mcpServers}
              activeMcpIds={activeSession?.activeMcpIds || []}
              onToggleMcp={handleToggleMcp}
              skills={skills}
              activeSkillIds={activeSession?.activeSkillIds || []}
              onToggleSkill={handleToggleSkill}
              workspaceFiles={workspaceFiles}
              attachments={attachments}
              onAttachmentsChange={setAttachments}
              prompt={prompt}
              onPromptChange={setPrompt}
              onSubmit={() => handleSendPrompt()}
              onStop={handleStop}
              running={running}
            />
          </section>

          {/* Right Workbench Resize Handle */}
          {wbOpen && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Geser lebar panel Workbench (klik dua kali untuk reset)"
              title="Geser untuk ubah lebar panel kanan · Klik 2x untuk reset"
              onMouseDown={(e) => {
                e.preventDefault();
                setResizingSide('right');
              }}
              onDoubleClick={() => setRightWidth(DEFAULT_RIGHT_WIDTH)}
              className="hidden lg:flex w-[6px] -mx-[3px] z-20 cursor-col-resize items-center justify-center group shrink-0 select-none"
            >
              <div
                className={`w-[2px] h-full transition-colors ${
                  resizingSide === 'right'
                    ? 'bg-[#666666]'
                    : 'bg-transparent group-hover:bg-[#333333]'
                }`}
              />
            </div>
          )}

          <Workbench
            open={wbOpen}
            width={rightWidth}
            isResizing={resizingSide !== null}
            mobileOpen={mobileWbOpen}
            onToggleOpen={() => setWbOpen((o) => !o)}
            onCloseMobile={() => setMobileWbOpen(false)}
            workspace={activeWorkspace}
            sessionId={activeSession?.id || null}
            planItems={planItems}
            onRefreshPlan={() => refreshSessionDetails(activeSession?.id || null)}
          />
        </main>
      )}
    </div>
  );
}
export default App;
