import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  Copy,
  Cpu,
  GitBranch,
  Layers,
  Plug,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { AgentLogo } from './AgentLogo';

interface LandingPageProps {
  onLaunchApp: () => void;
}

type Lang = 'en' | 'id';

const COPY = {
  en: {
    navFeatures: 'Features',
    navAgents: 'Agents',
    navQuickstart: 'Quickstart',
    launch: 'Launch Workspace',
    eyebrow: 'LOCAL-FIRST MULTI-AGENT WORKBENCH',
    heroTitle1: 'One dark workbench for',
    heroTitle2: 'every coding agent.',
    heroSub:
      'Run Claude Code, Command Code, Codex, Gemini CLI, OpenCode, Ollama, and OpenRouter side by side. Hand off tasks mid-flight without losing repository context, Git diffs, Skills, MCP tools, or Memory.',
    ctaPrimary: 'Open Live Workspace',
    ctaCopy: 'Copy quickstart',
    copied: 'Copied',
    previewLabel: 'Interactive Handoff Preview',
    previewHint: 'Click an agent to switch mid-session',
    agentsHeading: 'Use the subscriptions & models you already pay for',
    agentsSub:
      'Auto-detects local CLI/ACP binaries (including your existing Command Code, Claude Code, or Codex plans) and discovers live models from any OpenAI-compatible API or Ollama.',
    featuresHeading: 'Built for daily shipping, not toy demos',
    features: [
      {
        title: 'Seamless Agent Handoff',
        desc: 'Plan with Claude Code, implement with Command Code or Codex, and review diffs with Gemini or OpenRouter. Full history, Memory, Skills, and Git diff travel with the task.',
      },
      {
        title: 'GitHub-Native Skills & Live MCP',
        desc: 'Paste any GitHub repo URL to import SKILL.md workflows or MCP servers. Native JSON-RPC 2.0 stdio/SSE runtime exposes real MCP tools directly to API agents.',
      },
      {
        title: 'Auto Model Discovery & Reasoning Effort',
        desc: 'Automatically fetches available models from /v1/models and Ollama /api/tags. Switch models and reasoning effort (low / medium / high / max) right from the composer.',
      },
      {
        title: 'Capabilities & Human-in-the-Loop Approvals',
        desc: 'Toggle Read Files, Edit Files, Run Shell, Web, MCP, and Vision per agent. Pause sensitive writes or shell commands with inline Approve / Reject cards.',
      },
      {
        title: 'Isolated Git Worktrees per Session',
        desc: 'Spin up a dedicated Git worktree branch per session in one click so parallel agents never overwrite each other’s changes.',
      },
      {
        title: 'Real Interactive PTY Terminal',
        desc: 'Built-in xterm.js terminal wired to a live POSIX PTY scoped to your workspace or active worktree — full ANSI color, resize, and interactive prompts.',
      },
    ],
    quickHeading: 'Runs 100% on your machine',
    quickSub: 'Local SQLite database. Your source code, local CLI auth, and API keys never leave your computer.',
    footerTag: 'Switchboard — Local-first multi-agent developer workbench.',
  },
  id: {
    navFeatures: 'Fitur',
    navAgents: 'Agents',
    navQuickstart: 'Mulai Cepat',
    launch: 'Buka Workspace',
    eyebrow: 'WORKBENCH MULTI-AGENT LOKAL',
    heroTitle1: 'Satu ruang kerja gelap untuk',
    heroTitle2: 'semua coding agent.',
    heroSub:
      'Jalankan Claude Code, Command Code, Codex, Gemini CLI, OpenCode, Ollama, dan OpenRouter dalam satu tempat. Oper task di tengah jalan tanpa kehilangan konteks repo, Git diff, Skills, MCP, maupun Memory.',
    ctaPrimary: 'Buka Workspace Sekarang',
    ctaCopy: 'Salin perintah',
    copied: 'Tersalin',
    previewLabel: 'Preview Interaktif Oper Agent',
    previewHint: 'Klik agent di bawah untuk simulasi handoff',
    agentsHeading: 'Pakai langganan & model yang sudah kamu punya',
    agentsSub:
      'Otomatis mendeteksi CLI/ACP lokal (termasuk langganan Command Code, Claude Code, atau Codex) dan membaca daftar model live dari API OpenAI-compatible maupun Ollama.',
    featuresHeading: 'Dibangun untuk kerja harian, bukan sekadar demo',
    features: [
      {
        title: 'Oper Agent Tanpa Putus Konteks',
        desc: 'Buat rencana di Claude Code, eksekusi di Command Code atau Codex, lalu review diff di Gemini atau OpenRouter. Riwayat, Memory, Skills, dan Git diff ikut terbawa.',
      },
      {
        title: 'Import Skills & MCP dari Link GitHub',
        desc: 'Cukup tempel link repo GitHub untuk impor SKILL.md atau MCP server. Client JSON-RPC 2.0 (stdio/SSE) mengeksekusi tool MCP langsung dari agent.',
      },
      {
        title: 'Auto-Detect Model & Reasoning Effort',
        desc: 'Otomatis membaca model tersedia dari /v1/models dan Ollama /api/tags. Ganti model dan tingkat reasoning (low / medium / high / max) langsung dari composer.',
      },
      {
        title: 'Capabilities & Approval Interaktif',
        desc: 'Atur izin Read Files, Edit Files, Run Shell, Web, MCP, dan Vision per agent. Mode Tanya Dulu akan mem-pause eksekusi dengan kartu Izinkan / Tolak.',
      },
      {
        title: 'Git Worktree Terisolasi per Sesi',
        desc: 'Satu klik untuk bikin branch Git Worktree terpisah per sesi supaya dua agent paralel tidak saling menimpa file.',
      },
      {
        title: 'Terminal PTY Interaktif (xterm.js)',
        desc: 'Terminal xterm.js asli terhubung ke POSIX PTY di folder workspace atau worktree aktif — mendukung warna ANSI dan prompt interaktif.',
      },
    ],
    quickHeading: 'Jalan 100% di mesin lokal kamu',
    quickSub: 'Database SQLite lokal. Kode sumber, login CLI, dan API key tidak pernah dikirim ke server pihak ketiga.',
    footerTag: 'Switchboard — Workbench multi-agent lokal untuk developer.',
  },
} as const;

const AGENTS_SHOWCASE = [
  { id: 'claude', name: 'Claude Code', kind: 'CLI', model: 'claude-sonnet-4-5', step: 'Read packages/server/src/auth.ts', log: 'Mapped 3 middleware guards and proposed token refresh plan.' },
  { id: 'commandcode', name: 'Command Code', kind: 'CLI / ACP', model: 'Auto (Plan)', step: 'Edit packages/server/src/auth.ts (+24 -6)', log: 'Applied refresh rotation and updated unit tests via local subscription.' },
  { id: 'codex', name: 'Codex', kind: 'CLI', model: 'gpt-5-codex', step: 'Run pnpm test auth.spec.ts', log: 'All 14 assertions passed in 0.84s on isolated worktree branch.' },
  { id: 'openrouter', name: 'OpenRouter', kind: 'API · 466 models', model: 'claude-opus-4-1 · max', step: 'MCP:github_pr -> create_review', log: 'Verified diff cleanliness and attached security checklist.' },
];

const ALL_LOGOS = [
  { logo: 'claude', label: 'Claude Code', meta: 'Local CLI' },
  { logo: 'commandcode', label: 'Command Code', meta: 'CLI / ACP' },
  { logo: 'codex', label: 'Codex', meta: 'Local CLI' },
  { logo: 'gemini', label: 'Gemini CLI', meta: 'Local CLI' },
  { logo: 'opencode', label: 'OpenCode', meta: 'Local CLI' },
  { logo: 'ollama', label: 'Ollama', meta: 'Local API' },
  { logo: 'openrouter', label: 'OpenRouter', meta: '466+ Models' },
];

const FEATURE_ICONS = [ArrowRightLeft, Plug, Sliders, ShieldCheck, GitBranch, Terminal];

export const LandingPage: React.FC<LandingPageProps> = ({ onLaunchApp }) => {
  const [lang, setLang] = useState<Lang>('en');
  const [activeAgentIdx, setActiveAgentIdx] = useState(1);
  const [effort, setEffort] = useState<'low' | 'medium' | 'high' | 'max'>('high');
  const [copiedCmd, setCopiedCmd] = useState(false);

  const t = COPY[lang];
  const currentAgent = AGENTS_SHOWCASE[activeAgentIdx];

  const quickstartCmd = 'git clone https://github.com/iffatazriel/switchboard && cd switchboard && pnpm install && pnpm dev';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(quickstartCmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-black text-[#ECECEC] selection:bg-[#262626] selection:text-white">
      {/* Sticky Navbar */}
      <header className="sticky top-0 z-30 bg-black/85 backdrop-blur-md border-b border-[#161616]">
        <div className="max-w-[1080px] mx-auto px-5 h-[58px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-[7px] bg-[#0D0D0D] border border-[#242424] grid place-items-center">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <rect x="2" y="2.5" width="5" height="5" rx="1.2" stroke="#ECECEC" strokeWidth="1.4" />
                <rect x="9" y="8.5" width="5" height="5" rx="1.2" fill="#ECECEC" />
                <path d="M7 5H11.5V8.5M4.5 7.5V11H9" stroke="#8E8E8E" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </span>
            <span className="text-[14.5px] font-semibold tracking-[-0.02em]">Switchboard</span>
            <span className="hidden sm:inline-block font-mono text-[10.5px] text-[#8E8E8E] px-1.5 py-0.5 rounded bg-[#0D0D0D] border border-[#161616]">
              v1.0
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-[13px] text-[#8E8E8E]">
            <a href="#agents" className="hover:text-[#ECECEC] transition-colors">
              {t.navAgents}
            </a>
            <a href="#features" className="hover:text-[#ECECEC] transition-colors">
              {t.navFeatures}
            </a>
            <a href="#quickstart" className="hover:text-[#ECECEC] transition-colors">
              {t.navQuickstart}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-[#0D0D0D] border border-[#1F1F1F] rounded-[7px] p-0.5 font-mono text-[11px]">
              {(['en', 'id'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2 py-1 rounded-[5px] uppercase transition-colors ${
                    lang === code ? 'bg-[#1F1F1F] text-[#ECECEC]' : 'text-[#666666] hover:text-[#CCCCCC]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onLaunchApp}
              className="h-[34px] px-3.5 rounded-[7px] bg-[#EDEDED] text-black text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
            >
              <span>{t.launch}</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-[1080px] mx-auto px-5 pt-16 sm:pt-24 pb-16">
        <div className="max-w-[740px]">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#0A0A0A] border border-[#1F1F1F] font-mono text-[11px] text-[#8E8E8E] mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-[#ECECEC]" />
            <span>{t.eyebrow}</span>
          </div>

          <h1 className="text-[38px] sm:text-[56px] font-semibold tracking-[-0.035em] leading-[1.06] text-[#F5F5F5]">
            {t.heroTitle1}
            <br />
            <span className="text-[#8E8E8E]">{t.heroTitle2}</span>
          </h1>

          <p className="mt-5 text-[15.5px] sm:text-[17px] leading-[1.65] text-[#8E8E8E] max-w-[630px]">
            {t.heroSub}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onLaunchApp}
              className="h-[42px] px-5 rounded-[9px] bg-[#EDEDED] text-black text-[13.5px] font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              <span>{t.ctaPrimary}</span>
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="h-[42px] px-4 rounded-[9px] bg-[#0D0D0D] border border-[#1F1F1F] hover:border-[#2C2C2C] text-[13px] font-mono text-[#CCCCCC] inline-flex items-center gap-2 transition-colors"
            >
              {copiedCmd ? <Check size={14} /> : <Copy size={14} className="text-[#8E8E8E]" />}
              <span>{copiedCmd ? t.copied : t.ctaCopy}</span>
            </button>
          </div>
        </div>

        {/* Interactive Product Preview Frame */}
        <div className="mt-14 rounded-[14px] border border-[#1C1C1C] bg-[#060606] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.9)]">
          {/* Window Bar */}
          <div className="h-[44px] px-4 border-b border-[#161616] flex items-center justify-between gap-3 bg-[#090909]">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#222222]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#222222]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#222222]" />
              <span className="ml-2 font-mono text-[11.5px] text-[#8E8E8E]">{t.previewLabel}</span>
            </div>
            <div className="hidden sm:flex items-center gap-2 font-mono text-[11px] text-[#666666]">
              <GitBranch size={11} />
              <span>agent/auth-refresh</span>
              <span className="px-1.5 py-0.5 rounded bg-[#141414] border border-[#222222] text-[#CCCCCC]">WT</span>
            </div>
          </div>

          {/* Interactive Agent Switcher Bar */}
          <div className="px-4 py-3 border-b border-[#161616] flex flex-wrap items-center justify-between gap-3 bg-black">
            <div className="flex flex-wrap items-center gap-1.5">
              {AGENTS_SHOWCASE.map((ag, idx) => (
                <button
                  key={ag.id}
                  type="button"
                  onClick={() => setActiveAgentIdx(idx)}
                  className={`h-[32px] px-2.5 rounded-[7px] border text-[12px] inline-flex items-center gap-2 transition-colors ${
                    activeAgentIdx === idx
                      ? 'bg-[#141414] border-[#2E2E2E] text-[#ECECEC]'
                      : 'bg-[#080808] border-[#161616] text-[#8E8E8E] hover:text-[#ECECEC]'
                  }`}
                >
                  <AgentLogo logo={ag.id} size={14} />
                  <span className="font-medium">{ag.name}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#666666]">
              <span>effort:</span>
              {(['low', 'medium', 'high', 'max'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setEffort(lvl)}
                  className={`px-2 py-0.5 rounded border capitalize transition-colors ${
                    effort === lvl
                      ? 'bg-[#141414] border-[#2C2C2C] text-[#ECECEC]'
                      : 'border-transparent text-[#666666] hover:text-[#AAAAAA]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Split Stage: Timeline + Workbench */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Timeline Side */}
            <div className="lg:col-span-7 p-5 sm:p-6 bg-black flex flex-col gap-4 border-b lg:border-b-0 lg:border-r border-[#161616]">
              <div className="self-end max-w-[85%] rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] px-3.5 py-2.5 text-[13px] text-[#ECECEC]">
                Refactor JWT refresh rotation in <span className="font-mono text-[#CCCCCC]">@packages/server/src/auth.ts</span> and run tests on a separate worktree.
              </div>

              <div className="flex items-center gap-2 text-[11.5px] text-[#666666] font-mono">
                <span className="h-px flex-1 bg-[#161616]" />
                <span>handoff → {currentAgent.name} ({currentAgent.model} · {effort})</span>
                <span className="h-px flex-1 bg-[#161616]" />
              </div>

              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2">
                  <AgentLogo logo={currentAgent.id} size={16} />
                  <span className="text-[13px] font-semibold text-[#ECECEC]">{currentAgent.name}</span>
                  <span className="font-mono text-[11px] text-[#666666]">{currentAgent.kind}</span>
                </div>
                <div className="px-3 py-2 rounded-[8px] bg-[#080808] border border-[#161616] font-mono text-[11.5px] text-[#CCCCCC] flex items-center justify-between gap-2">
                  <span className="truncate">{currentAgent.step}</span>
                  <span className="text-[#666666] shrink-0">ok</span>
                </div>
                <p className="text-[13.5px] leading-relaxed text-[#CCCCCC]">{currentAgent.log}</p>
              </div>

              <div className="mt-1 pt-3 border-t border-[#141414] flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#666666]">
                <span className="px-2 py-0.5 rounded bg-[#0D0D0D] border border-[#1A1A1A] text-[#AAAAAA]">/review-pr</span>
                <span className="px-2 py-0.5 rounded bg-[#0D0D0D] border border-[#1A1A1A] text-[#AAAAAA]">MCP: 2 active</span>
                <span className="px-2 py-0.5 rounded bg-[#0D0D0D] border border-[#1A1A1A] text-[#AAAAAA]">Memory: 3 rules</span>
                <span className="ml-auto text-[#555555]">{t.previewHint}</span>
              </div>
            </div>

            {/* Workbench Side */}
            <div className="lg:col-span-5 p-5 bg-[#060606] flex flex-col gap-3">
              <div className="flex items-center gap-3 font-mono text-[11.5px] border-b border-[#161616] pb-2.5">
                <span className="text-[#ECECEC] font-medium">Changes (1)</span>
                <span className="text-[#666666]">Terminal (PTY)</span>
                <span className="text-[#666666]">Files</span>
                <span className="text-[#666666]">Plan</span>
              </div>
              <pre className="p-3 rounded-[8px] bg-black border border-[#161616] font-mono text-[11px] leading-[1.65] overflow-x-auto text-[#8E8E8E]">
{`@@ -42,6 +42,10 @@ export async function rotateToken(id) {
-  const token = signJwt(id);
-  return { token };
+  const prev = await db.revokeToken(id);
+  const token = signJwt(id, { family: prev.family });
+  await db.storeRefreshToken(id, token);
+  return { token, rotated: true };
 }`}
              </pre>
              <div className="p-3 rounded-[8px] bg-[#0D0D0D] border border-[#242424] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold text-[#ECECEC]">Approval · run_shell</div>
                  <div className="font-mono text-[11px] text-[#8E8E8E] truncate">pnpm test auth.spec.ts</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-2 py-1 rounded-[5px] bg-black border border-[#1F1F1F] text-[11px] text-[#8E8E8E]">Reject</span>
                  <span className="px-2.5 py-1 rounded-[5px] bg-[#EDEDED] text-black text-[11px] font-semibold">Approve</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Agents Strip */}
      <section id="agents" className="border-y border-[#141414] bg-[#050505]">
        <div className="max-w-[1080px] mx-auto px-5 py-14">
          <div className="max-w-[600px]">
            <h2 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.025em]">{t.agentsHeading}</h2>
            <p className="mt-2 text-[14px] text-[#8E8E8E] leading-relaxed">{t.agentsSub}</p>
          </div>
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {ALL_LOGOS.map((item) => (
              <div
                key={item.logo}
                className="p-3.5 rounded-[10px] bg-black border border-[#161616] flex flex-col gap-2.5"
              >
                <AgentLogo logo={item.logo} size={20} />
                <div>
                  <div className="text-[13px] font-medium text-[#ECECEC]">{item.label}</div>
                  <div className="font-mono text-[11px] text-[#666666]">{item.meta}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="max-w-[1080px] mx-auto px-5 py-20">
        <div className="flex items-center gap-2 font-mono text-[11px] text-[#8E8E8E] mb-3">
          <Sparkles size={12} />
          <span>ARCHITECTURE</span>
        </div>
        <h2 className="text-[26px] sm:text-[32px] font-semibold tracking-[-0.03em] max-w-[560px]">
          {t.featuresHeading}
        </h2>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {t.features.map((feat, i) => {
            const Icon = FEATURE_ICONS[i] || Layers;
            return (
              <div
                key={feat.title}
                className="p-5 rounded-[12px] bg-[#060606] border border-[#161616] hover:border-[#262626] transition-colors flex flex-col gap-3"
              >
                <div className="w-8 h-8 rounded-[7px] bg-[#0D0D0D] border border-[#1F1F1F] grid place-items-center text-[#CCCCCC]">
                  <Icon size={15} />
                </div>
                <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[#ECECEC]">{feat.title}</h3>
                <p className="text-[13.5px] leading-relaxed text-[#8E8E8E]">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quickstart */}
      <section id="quickstart" className="border-t border-[#141414] bg-[#050505]">
        <div className="max-w-[1080px] mx-auto px-5 py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#8E8E8E] mb-3">
              <Cpu size={12} />
              <span>LOCAL DAEMON + SQLITE</span>
            </div>
            <h2 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.03em]">{t.quickHeading}</h2>
            <p className="mt-3 text-[14px] leading-relaxed text-[#8E8E8E]">{t.quickSub}</p>
            <button
              type="button"
              onClick={onLaunchApp}
              className="mt-6 h-[38px] px-4 rounded-[8px] bg-[#EDEDED] text-black text-[13px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
            >
              <span>{t.ctaPrimary}</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="lg:col-span-7 rounded-[12px] bg-black border border-[#1C1C1C] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#161616] flex items-center justify-between font-mono text-[11px] text-[#666666]">
              <span>terminal</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 text-[#CCCCCC] hover:text-white"
              >
                {copiedCmd ? <Check size={12} /> : <Copy size={12} />}
                <span>{copiedCmd ? t.copied : t.ctaCopy}</span>
              </button>
            </div>
            <pre className="p-4 font-mono text-[12.5px] leading-[1.8] text-[#CCCCCC] overflow-x-auto">
{`$ git clone https://github.com/iffatazriel/switchboard
$ cd switchboard
$ pnpm install
$ pnpm dev

[switchboard:server] listening on http://127.0.0.1:4310
[switchboard:web]    ready on     http://localhost:5173`}
            </pre>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#141414] bg-black">
        <div className="max-w-[1080px] mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-[12.5px] text-[#666666]">
          <span>{t.footerTag}</span>
          <button
            type="button"
            onClick={onLaunchApp}
            className="text-[#ECECEC] hover:underline inline-flex items-center gap-1"
          >
            <span>{t.launch}</span>
            <ArrowRight size={12} />
          </button>
        </div>
      </footer>
    </div>
  );
};
