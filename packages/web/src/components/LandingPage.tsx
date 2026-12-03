import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  Copy,
  GitBranch,
  Lock,
  Plug,
  ShieldCheck,
  Sliders,
  Terminal,
} from 'lucide-react';
import { AgentLogo } from './AgentLogo';

interface LandingPageProps {
  onLaunchApp: () => void;
}

type Lang = 'en' | 'id';
type Effort = 'low' | 'medium' | 'high' | 'max';

const COPY = {
  en: {
    navWorkflow: 'Workflow',
    navCapabilities: 'Capabilities',
    navQuickstart: 'Quickstart',
    launch: 'Open App',
    badge: 'Local-first · Open architecture · v1.0',
    heroLine1: 'Every coding agent.',
    heroLine2: 'One quiet workbench.',
    heroSub:
      'Use Claude Code, Command Code, Codex, Gemini CLI, OpenCode, Ollama, and OpenRouter in a single true-black workspace — with zero-loss handoff, live MCP tools, Git worktrees, and a real PTY terminal.',
    ctaPrimary: 'Launch Workspace',
    ctaCopy: 'Copy quickstart',
    copied: 'Copied',
    worksWith: 'WORKS WITH YOUR EXISTING CLI PLANS & API KEYS',
    previewHint: 'Try switching agents or effort level',
    flowEyebrow: 'SEAMLESS HANDOFF',
    flowTitle: 'Stop restarting context when you switch agents.',
    flowSub:
      'Plan with one model, implement with another, and verify with a third. Memory, GitHub Skills, MCP servers, and Git diffs move automatically with every handoff.',
    flowSteps: [
      {
        num: '01',
        stage: 'Plan & Scope',
        agent: 'Claude Code',
        logo: 'claude',
        detail: 'Reads repo architecture, @file mentions, and shared Memory to draft a clear checklist.',
      },
      {
        num: '02',
        stage: 'Build on Worktree',
        agent: 'Command Code',
        logo: 'commandcode',
        detail: 'Uses your local subscription plan on an isolated Git worktree branch so nothing collides.',
      },
      {
        num: '03',
        stage: 'Review & Ship',
        agent: 'Codex / OpenRouter',
        logo: 'codex',
        detail: 'Audits the live diff, runs tests with interactive approvals, and commits straight from Workbench.',
      },
    ],
    capEyebrow: 'CAPABILITIES',
    capTitle: 'Engineered for daily shipping.',
    capSub: 'Pure monochrome precision. No clutter, no cloud lock-in, no copy-pasting between terminals.',
    features: [
      {
        num: '01',
        title: 'Zero-Loss Agent Handoff',
        desc: 'Hand off any active session between CLI, ACP, and API agents while keeping full chat history, Memory rules, active Skills, and Git diff intact.',
      },
      {
        num: '02',
        title: 'GitHub Skills & Native MCP Runtime',
        desc: 'Paste any GitHub repo URL to import SKILL.md workflows or MCP servers. Built-in JSON-RPC 2.0 client (stdio & SSE) executes real MCP tools live.',
      },
      {
        num: '03',
        title: 'Live Model Discovery & Reasoning Effort',
        desc: 'Auto-fetches models from /v1/models and Ollama /api/tags. Switch models and reasoning effort (low / medium / high / max) directly in the composer.',
      },
      {
        num: '04',
        title: 'Per-Agent Capabilities & Approvals',
        desc: 'Granular toggles for Read, Edit, Shell, Web, MCP, and Vision. Ask mode pauses writes and shell commands with clean Approve / Reject cards.',
      },
      {
        num: '05',
        title: 'Isolated Git Worktrees',
        desc: 'Create a dedicated Git worktree per session in one click so multiple agents can work on parallel branches without overwriting each other.',
      },
      {
        num: '06',
        title: 'Interactive xterm.js PTY Terminal',
        desc: 'Full POSIX PTY terminal embedded in the Workbench, automatically scoped to the active workspace or worktree with ANSI color and resize support.',
      },
    ],
    quickEyebrow: 'LOCAL-FIRST BY DESIGN',
    quickTitle: 'Up and running in 30 seconds.',
    quickSub: 'Stored in local SQLite. Your code, CLI credentials, and API keys never leave your machine.',
    pills: ['Local SQLite', 'Bring Your Own CLI & API', 'Zero Telemetry'],
    finalTitle: 'Ready to unify your agents?',
    finalSub: 'Open the live workspace right now or run Switchboard locally on your machine.',
    footerLeft: 'Switchboard — Local-first multi-agent workbench.',
  },
  id: {
    navWorkflow: 'Alur Kerja',
    navCapabilities: 'Fitur Inti',
    navQuickstart: 'Mulai Cepat',
    launch: 'Buka App',
    badge: 'Local-first · Arsitektur terbuka · v1.0',
    heroLine1: 'Semua coding agent.',
    heroLine2: 'Satu ruang kerja tenang.',
    heroSub:
      'Gunakan Claude Code, Command Code, Codex, Gemini CLI, OpenCode, Ollama, dan OpenRouter dalam satu workspace true-black — lengkap dengan oper agent tanpa putus konteks, MCP runtime, Git worktree, dan terminal PTY asli.',
    ctaPrimary: 'Buka Workspace',
    ctaCopy: 'Salin perintah',
    copied: 'Tersalin',
    worksWith: 'LANGSUNG PAKAI LANGGANAN CLI & API KEY YANG SUDAH KAMU PUNYA',
    previewHint: 'Coba klik agent atau level effort di atas',
    flowEyebrow: 'OPER AGENT MULUS',
    flowTitle: 'Nggak perlu ulang konteks setiap ganti agent.',
    flowSub:
      'Rancang dengan satu agent, eksekusi dengan agent lain, dan review pakai model favoritmu. Memory, Skills GitHub, MCP, dan Git diff otomatis ikut terbawa.',
    flowSteps: [
      {
        num: '01',
        stage: 'Rancang & Scope',
        agent: 'Claude Code',
        logo: 'claude',
        detail: 'Membaca struktur repo, mention @file, dan Memory bersama untuk menyusun rencana kerja.',
      },
      {
        num: '02',
        stage: 'Eksekusi di Worktree',
        agent: 'Command Code',
        logo: 'commandcode',
        detail: 'Memakai paket langganan lokalmu di branch Git worktree terpisah agar perubahan tidak bertabrakan.',
      },
      {
        num: '03',
        stage: 'Review & Commit',
        agent: 'Codex / OpenRouter',
        logo: 'codex',
        detail: 'Mengaudit diff langsung, menjalankan tes dengan kartu Approval, lalu commit dari Workbench.',
      },
    ],
    capEyebrow: 'FITUR INTI',
    capTitle: 'Dirancang untuk kerja harian.',
    capSub: 'Monokrom presisi yang nyaman di mata. Tanpa bloat, tanpa ketergantungan cloud.',
    features: [
      {
        num: '01',
        title: 'Oper Agent Tanpa Putus Konteks',
        desc: 'Oper sesi aktif antar CLI, ACP, dan API agent sambil mempertahankan riwayat chat, Memory, Skills aktif, dan Git diff.',
      },
      {
        num: '02',
        title: 'Import Skills GitHub & Native MCP',
        desc: 'Tempel link repo GitHub untuk impor SKILL.md atau MCP server. Client JSON-RPC 2.0 (stdio & SSE) mengeksekusi tool MCP langsung.',
      },
      {
        num: '03',
        title: 'Auto-Detect Model & Reasoning Effort',
        desc: 'Otomatis membaca model dari /v1/models dan Ollama /api/tags. Ganti model serta level effort (low / medium / high / max) langsung di composer.',
      },
      {
        num: '04',
        title: 'Capabilities & Approval Interaktif',
        desc: 'Atur izin Read, Edit, Shell, Web, MCP, dan Vision per agent. Mode Tanya Dulu mem-pause eksekusi dengan kartu Izinkan / Tolak.',
      },
      {
        num: '05',
        title: 'Git Worktree Terisolasi',
        desc: 'Buat branch Git worktree terpisah per sesi dalam satu klik agar beberapa agent bisa bekerja paralel tanpa menimpa file.',
      },
      {
        num: '06',
        title: 'Terminal PTY Interaktif (xterm.js)',
        desc: 'Terminal POSIX PTY asli di dalam Workbench, otomatis mengikuti folder workspace atau worktree aktif dengan dukungan warna ANSI.',
      },
    ],
    quickEyebrow: 'LOKAL & PRIVAT',
    quickTitle: 'Siap jalan dalam 30 detik.',
    quickSub: 'Tersimpan di SQLite lokal. Kode sumber, login CLI, dan API key tidak pernah keluar dari komputermu.',
    pills: ['SQLite Lokal', 'Pakai CLI & API Sendiri', 'Tanpa Telemetry'],
    finalTitle: 'Siap satukan semua agent kamu?',
    finalSub: 'Coba live workspace sekarang atau jalankan Switchboard langsung di mesin lokalmu.',
    footerLeft: 'Switchboard — Workbench multi-agent lokal untuk developer.',
  },
} as const;

const AGENTS_SHOWCASE = [
  {
    id: 'claude',
    name: 'Claude Code',
    kind: 'Local CLI',
    model: 'claude-sonnet-4-5',
    step: 'Read packages/server/src/auth.ts',
    meta: '142 lines',
    log: 'Mapped 3 middleware guards and drafted a token-rotation plan with zero breaking changes.',
    diffFile: 'packages/server/src/auth.ts',
  },
  {
    id: 'commandcode',
    name: 'Command Code',
    kind: 'CLI / ACP Plan',
    model: 'Auto (Subscription)',
    step: 'Edit packages/server/src/auth.ts',
    meta: '+24 -6',
    log: 'Applied refresh token rotation and updated unit tests directly using your local Command Code plan.',
    diffFile: 'packages/server/src/auth.ts',
  },
  {
    id: 'codex',
    name: 'Codex',
    kind: 'Local CLI',
    model: 'gpt-5-codex',
    step: 'Run pnpm test auth.spec.ts',
    meta: '14 passed · 0.8s',
    log: 'Verified all auth rotation specs on isolated worktree branch agent/auth-refresh.',
    diffFile: 'packages/server/src/auth.spec.ts',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    kind: 'API · 466 models',
    model: 'claude-opus-4-1',
    step: 'MCP:github -> review_diff',
    meta: 'clean',
    log: 'Completed security pass across the worktree diff and attached review notes to session Memory.',
    diffFile: 'packages/server/src/auth.ts',
  },
];

const LOGO_STRIP = [
  { logo: 'claude', label: 'Claude Code' },
  { logo: 'commandcode', label: 'Command Code' },
  { logo: 'codex', label: 'Codex' },
  { logo: 'gemini', label: 'Gemini CLI' },
  { logo: 'opencode', label: 'OpenCode' },
  { logo: 'ollama', label: 'Ollama' },
  { logo: 'openrouter', label: 'OpenRouter' },
];

const FEATURE_ICONS = [ArrowRightLeft, Plug, Sliders, ShieldCheck, GitBranch, Terminal];

export const LandingPage: React.FC<LandingPageProps> = ({ onLaunchApp }) => {
  const [lang, setLang] = useState<Lang>('en');
  const [activeIdx, setActiveIdx] = useState(1);
  const [effort, setEffort] = useState<Effort>('high');
  const [copiedCmd, setCopiedCmd] = useState(false);

  const t = COPY[lang];
  const current = AGENTS_SHOWCASE[activeIdx];
  const quickstartCmd = 'git clone https://github.com/iffatazriel/switchboard && cd switchboard && pnpm install && pnpm dev';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(quickstartCmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-black text-[#ECECEC] selection:bg-[#262626] selection:text-white overflow-x-hidden">
      {/* Subtle monochrome top light-catch */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] z-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 45% at 50% -10%, rgba(255,255,255,0.065) 0%, rgba(255,255,255,0.015) 45%, transparent 75%)',
        }}
      />

      {/* Sticky Minimal Navbar */}
      <header className="sticky top-0 z-30 bg-black/80 backdrop-blur-md border-b border-[#141414]">
        <div className="max-w-[1040px] mx-auto px-5 h-[56px] flex items-center justify-between gap-4">
          <a href="#" className="flex items-center gap-2.5">
            <span className="w-[26px] h-[26px] rounded-[7px] bg-[#0B0B0B] border border-[#242424] grid place-items-center">
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                <rect x="2" y="2.5" width="5" height="5" rx="1.2" stroke="#ECECEC" strokeWidth="1.4" />
                <rect x="9" y="8.5" width="5" height="5" rx="1.2" fill="#ECECEC" />
                <path d="M7 5H11.5V8.5M4.5 7.5V11H9" stroke="#7A7A7A" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </span>
            <span className="text-[14px] font-semibold tracking-[-0.02em]">Switchboard</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-[13px] text-[#7A7A7A]">
            <a href="#workflow" className="hover:text-[#ECECEC] transition-colors">
              {t.navWorkflow}
            </a>
            <a href="#capabilities" className="hover:text-[#ECECEC] transition-colors">
              {t.navCapabilities}
            </a>
            <a href="#quickstart" className="hover:text-[#ECECEC] transition-colors">
              {t.navQuickstart}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-[#0A0A0A] border border-[#1B1B1B] rounded-[7px] p-0.5 font-mono text-[11px]">
              {(['en', 'id'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2 py-0.5 rounded-[5px] uppercase transition-colors ${
                    lang === code ? 'bg-[#1D1D1D] text-[#ECECEC]' : 'text-[#666666] hover:text-[#CCCCCC]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onLaunchApp}
              className="h-[32px] px-3.5 rounded-[7px] bg-[#EDEDED] text-black text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-white transition-colors"
            >
              <span>{t.launch}</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Centered Editorial Hero */}
        <section className="max-w-[1040px] mx-auto px-5 pt-20 sm:pt-28 pb-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0A0A0A] border border-[#1C1C1C] font-mono text-[11px] text-[#8E8E8E]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#EDEDED]" />
            <span>{t.badge}</span>
          </div>

          <h1 className="mt-7 text-[42px] sm:text-[64px] font-semibold tracking-[-0.04em] leading-[1.03] text-[#F5F5F5]">
            {t.heroLine1}
            <br />
            <span className="text-[#787878]">{t.heroLine2}</span>
          </h1>

          <p className="mt-6 mx-auto max-w-[600px] text-[15.5px] sm:text-[17px] leading-[1.65] text-[#8E8E8E]">
            {t.heroSub}
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onLaunchApp}
              className="h-[42px] px-5 rounded-[9px] bg-[#EDEDED] text-black text-[13.5px] font-semibold inline-flex items-center gap-2 hover:bg-white transition-colors"
            >
              <span>{t.ctaPrimary}</span>
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="h-[42px] px-4 rounded-[9px] bg-[#0A0A0A] border border-[#1E1E1E] hover:border-[#2E2E2E] text-[13px] font-mono text-[#CCCCCC] inline-flex items-center gap-2 transition-colors"
            >
              {copiedCmd ? <Check size={14} /> : <Copy size={14} className="text-[#7A7A7A]" />}
              <span>{copiedCmd ? t.copied : t.ctaCopy}</span>
            </button>
          </div>

          {/* Clean Borderless Logo Bar */}
          <div className="mt-14 pt-8 border-t border-[#141414]">
            <div className="font-mono text-[10.5px] tracking-[0.12em] text-[#555555] uppercase mb-5">
              {t.worksWith}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3.5">
              {LOGO_STRIP.map((item) => (
                <div key={item.logo} className="inline-flex items-center gap-2 text-[13px] text-[#9A9A9A]">
                  <AgentLogo logo={item.logo} size={17} />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Workspace Showcase Frame */}
          <div className="mt-14 text-left rounded-[16px] border border-[#1C1C1C] bg-[#050505] overflow-hidden shadow-[0_32px_100px_rgba(0,0,0,0.95)] ring-1 ring-white/[0.04]">
            {/* Top Chrome */}
            <div className="h-[44px] px-4 border-b border-[#141414] flex items-center justify-between gap-3 bg-[#080808]">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1E1E1E]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#1E1E1E]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#1E1E1E]" />
                <span className="ml-2 font-mono text-[11.5px] text-[#7A7A7A]">switchboard / auth-refresh</span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px] text-[#7A7A7A]">
                <GitBranch size={11} />
                <span className="hidden sm:inline">agent/auth-refresh</span>
                <span className="px-1.5 py-0.5 rounded bg-[#141414] border border-[#222222] text-[#D4D4D4]">WT</span>
              </div>
            </div>

            {/* Interactive Controls Row */}
            <div className="px-4 py-2.5 border-b border-[#141414] flex flex-wrap items-center justify-between gap-3 bg-black">
              <div className="flex flex-wrap items-center gap-1.5">
                {AGENTS_SHOWCASE.map((ag, idx) => (
                  <button
                    key={ag.id}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`h-[30px] px-2.5 rounded-[7px] border text-[12px] inline-flex items-center gap-2 transition-all ${
                      activeIdx === idx
                        ? 'bg-[#141414] border-[#2C2C2C] text-[#F0F0F0]'
                        : 'bg-transparent border-transparent text-[#7A7A7A] hover:text-[#CCCCCC] hover:bg-[#0B0B0B]'
                    }`}
                  >
                    <AgentLogo logo={ag.id} size={14} />
                    <span className="font-medium">{ag.name}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 font-mono text-[11px]">
                <span className="text-[#555555] mr-1">effort</span>
                {(['low', 'medium', 'high', 'max'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setEffort(lvl)}
                    className={`px-2 py-0.5 rounded-[5px] capitalize transition-colors ${
                      effort === lvl ? 'bg-[#171717] text-[#ECECEC] border border-[#2A2A2A]' : 'text-[#666666] hover:text-[#AAAAAA]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            {/* Split Workspace Interior */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Timeline Pane */}
              <div className="lg:col-span-7 p-5 sm:p-6 bg-black flex flex-col gap-4 border-b lg:border-b-0 lg:border-r border-[#141414]">
                <div className="self-end max-w-[88%] rounded-[12px] bg-[#0C0C0C] border border-[#1C1C1C] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#E5E5E5]">
                  Refactor JWT refresh rotation in <span className="font-mono text-[#BDBDBD]">@packages/server/src/auth.ts</span> and verify on an isolated worktree.
                </div>

                <div className="flex items-center gap-2.5 font-mono text-[11px] text-[#555555]">
                  <span className="h-px flex-1 bg-[#141414]" />
                  <span>
                    {current.name} · {current.model} · {effort}
                  </span>
                  <span className="h-px flex-1 bg-[#141414]" />
                </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <AgentLogo logo={current.id} size={16} />
                    <span className="text-[13px] font-semibold text-[#ECECEC]">{current.name}</span>
                    <span className="font-mono text-[11px] text-[#666666]">{current.kind}</span>
                  </div>

                  <div className="px-3 py-2 rounded-[8px] bg-[#080808] border border-[#161616] font-mono text-[11.5px] flex items-center justify-between gap-3">
                    <span className="text-[#CCCCCC] truncate">{current.step}</span>
                    <span className="text-[#666666] shrink-0">{current.meta}</span>
                  </div>

                  <p className="text-[13.5px] leading-relaxed text-[#B8B8B8]">{current.log}</p>
                </div>

                <div className="mt-auto pt-3 border-t border-[#121212] flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#555555]">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#0A0A0A] border border-[#181818] text-[#9A9A9A]">/review-pr</span>
                    <span className="px-2 py-0.5 rounded bg-[#0A0A0A] border border-[#181818] text-[#9A9A9A]">MCP: 2</span>
                    <span className="px-2 py-0.5 rounded bg-[#0A0A0A] border border-[#181818] text-[#9A9A9A]">Memory: 3</span>
                  </div>
                  <span>{t.previewHint}</span>
                </div>
              </div>

              {/* Workbench Pane */}
              <div className="lg:col-span-5 p-5 sm:p-6 bg-[#060606] flex flex-col gap-3.5">
                <div className="flex items-center justify-between border-b border-[#141414] pb-2.5">
                  <div className="flex items-center gap-3.5 font-mono text-[11.5px]">
                    <span className="text-[#ECECEC] font-medium">Changes</span>
                    <span className="text-[#555555]">Terminal</span>
                    <span className="text-[#555555]">Files</span>
                    <span className="text-[#555555]">Plan</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#555555] truncate max-w-[140px]">{current.diffFile}</span>
                </div>

                <pre className="p-3.5 rounded-[9px] bg-black border border-[#151515] font-mono text-[11px] leading-[1.7] overflow-x-auto text-[#7A7A7A]">
{`@@ -42,5 +42,9 @@ export async function rotateToken(id) {
-  const token = signJwt(id);
-  return { token };
+  const prev = await db.revokeToken(id);
+  const token = signJwt(id, { family: prev.family });
+  await db.storeRefreshToken(id, token);
+  return { token, rotated: true };
 }`}
                </pre>

                <div className="p-3 rounded-[9px] bg-[#0B0B0B] border border-[#1E1E1E] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[#ECECEC]">Approval · run_shell</div>
                    <div className="font-mono text-[11px] text-[#7A7A7A] truncate">pnpm test auth.spec.ts</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-1 rounded-[5px] bg-black border border-[#1D1D1D] text-[11px] text-[#8E8E8E]">
                      Reject
                    </span>
                    <span className="px-2.5 py-1 rounded-[5px] bg-[#EDEDED] text-black text-[11px] font-semibold">
                      Approve
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Handoff Workflow */}
        <section id="workflow" className="border-t border-[#141414]">
          <div className="max-w-[1040px] mx-auto px-5 py-24">
            <div className="max-w-[580px]">
              <div className="font-mono text-[11px] tracking-[0.12em] text-[#666666] uppercase">{t.flowEyebrow}</div>
              <h2 className="mt-3 text-[28px] sm:text-[36px] font-semibold tracking-[-0.03em] leading-[1.12]">
                {t.flowTitle}
              </h2>
              <p className="mt-3.5 text-[15px] leading-relaxed text-[#8E8E8E]">{t.flowSub}</p>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-3 border-t border-l border-[#161616]">
              {t.flowSteps.map((step) => (
                <div
                  key={step.num}
                  className="p-6 sm:p-7 border-r border-b border-[#161616] bg-black flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-[#555555]">{step.num}</span>
                    <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[6px] bg-[#0B0B0B] border border-[#1A1A1A] text-[11.5px] text-[#CCCCCC]">
                      <AgentLogo logo={step.logo} size={13} />
                      <span>{step.agent}</span>
                    </div>
                  </div>
                  <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#ECECEC]">{step.stage}</h3>
                  <p className="text-[13.5px] leading-relaxed text-[#8E8E8E]">{step.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Architectural Hairline Capabilities Grid */}
        <section id="capabilities" className="border-t border-[#141414] bg-[#040404]">
          <div className="max-w-[1040px] mx-auto px-5 py-24">
            <div className="max-w-[540px]">
              <div className="font-mono text-[11px] tracking-[0.12em] text-[#666666] uppercase">{t.capEyebrow}</div>
              <h2 className="mt-3 text-[28px] sm:text-[36px] font-semibold tracking-[-0.03em] leading-[1.12]">
                {t.capTitle}
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#8E8E8E]">{t.capSub}</p>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-t border-l border-[#161616]">
              {t.features.map((feat, i) => {
                const Icon = FEATURE_ICONS[i];
                return (
                  <div
                    key={feat.num}
                    className="p-6 sm:p-7 border-r border-b border-[#161616] bg-black/70 hover:bg-[#080808] transition-colors flex flex-col gap-3.5"
                  >
                    <div className="flex items-center justify-between text-[#666666]">
                      <Icon size={16} className="text-[#CCCCCC]" />
                      <span className="font-mono text-[11px]">{feat.num}</span>
                    </div>
                    <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[#ECECEC]">{feat.title}</h3>
                    <p className="text-[13.5px] leading-relaxed text-[#8E8E8E]">{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Local-First Quickstart */}
        <section id="quickstart" className="border-t border-[#141414]">
          <div className="max-w-[1040px] mx-auto px-5 py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.12em] text-[#666666] uppercase">
                <Lock size={11} />
                <span>{t.quickEyebrow}</span>
              </div>
              <h2 className="mt-3 text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-[1.12]">
                {t.quickTitle}
              </h2>
              <p className="mt-3.5 text-[14.5px] leading-relaxed text-[#8E8E8E]">{t.quickSub}</p>
              <div className="mt-6 flex flex-wrap gap-2">
                {t.pills.map((pill) => (
                  <span
                    key={pill}
                    className="px-2.5 py-1 rounded-full bg-[#0A0A0A] border border-[#1B1B1B] font-mono text-[11px] text-[#9A9A9A]"
                  >
                    {pill}
                  </span>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-[12px] bg-[#050505] border border-[#1A1A1A] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#141414] flex items-center justify-between font-mono text-[11px] text-[#666666]">
                <span>bash</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 text-[#CCCCCC] hover:text-white transition-colors"
                >
                  {copiedCmd ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedCmd ? t.copied : t.ctaCopy}</span>
                </button>
              </div>
              <pre className="p-5 font-mono text-[12.5px] leading-[1.85] text-[#D4D4D4] overflow-x-auto">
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

        {/* Quiet Final CTA */}
        <section className="border-t border-[#141414] bg-[#040404]">
          <div className="max-w-[1040px] mx-auto px-5 py-20 text-center">
            <h2 className="text-[28px] sm:text-[38px] font-semibold tracking-[-0.035em]">{t.finalTitle}</h2>
            <p className="mt-3 text-[15px] text-[#8E8E8E] max-w-[460px] mx-auto">{t.finalSub}</p>
            <div className="mt-7">
              <button
                type="button"
                onClick={onLaunchApp}
                className="h-[42px] px-6 rounded-[9px] bg-[#EDEDED] text-black text-[13.5px] font-semibold inline-flex items-center gap-2 hover:bg-white transition-colors"
              >
                <span>{t.ctaPrimary}</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#141414] bg-black">
        <div className="max-w-[1040px] mx-auto px-5 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-[12.5px] text-[#666666]">
          <span>{t.footerLeft}</span>
          <button
            type="button"
            onClick={onLaunchApp}
            className="text-[#CCCCCC] hover:text-white inline-flex items-center gap-1 transition-colors"
          >
            <span>{t.ctaPrimary}</span>
            <ArrowRight size={12} />
          </button>
        </div>
      </footer>
    </div>
  );
};
