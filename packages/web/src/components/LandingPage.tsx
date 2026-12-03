import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  Copy,
  FileCode2,
  GitBranch,
  Layers,
  Lock,
  Plug,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { AgentLogo } from './AgentLogo';

interface LandingPageProps {
  onLaunchApp: () => void;
}

type Lang = 'en' | 'id';
type Effort = 'low' | 'medium' | 'high' | 'max';
type DemoTab = 'changes' | 'terminal' | 'mcp';

const COPY = {
  en: {
    navProduct: 'Product',
    navFeatures: 'Bento',
    navQuickstart: 'Quickstart',
    launch: 'Open App',
    badge: 'LOCAL-FIRST MULTI-AGENT WORKBENCH',
    heroLine1: 'Every coding agent.',
    heroLine2: 'One obsidian workbench.',
    heroSub:
      'Run Claude Code, Command Code, Codex, Gemini CLI, OpenCode, Ollama, and OpenRouter in one workspace. Hand off tasks mid-flight without losing repository context, Git diffs, Skills, MCP tools, or Memory.',
    ctaPrimary: 'Launch Workspace',
    ctaCopy: 'Copy quickstart',
    copied: 'Copied',
    worksWith: 'USE THE SUBSCRIPTIONS & API KEYS YOU ALREADY OWN',
    bentoEyebrow: 'CRAFTED FOR DAILY SHIPPING',
    bentoTitle: 'Everything agents need, nothing in your way.',
    bentoSub: 'Interactive controls built right into the workspace — no config files to hand-edit, no context lost between models.',
    b1Tag: '01 · HANDOFF ENGINE',
    b1Title: 'Switch agents mid-task with zero context loss.',
    b1Desc: 'Plan with Claude Code, build using your Command Code subscription, and audit diffs with Codex or OpenRouter. Full history, Memory, Skills, and Git diffs travel automatically.',
    b2Tag: '02 · LIVE MODELS & EFFORT',
    b2Title: 'Auto-discovered models & reasoning effort.',
    b2Desc: 'Fetches /v1/models and Ollama /api/tags automatically. Tune reasoning effort from low to max per message.',
    b3Tag: '03 · GITHUB SKILLS & NATIVE MCP',
    b3Title: 'Paste a GitHub repo. Run real MCP tools.',
    b3Desc: 'Auto-imports SKILL.md and MCP configs. Built-in JSON-RPC 2.0 client (stdio & SSE) executes real MCP tools natively.',
    b4Tag: '04 · CAPABILITIES & APPROVALS',
    b4Title: 'Granular control over every agent.',
    b4Desc: 'Toggle Read, Edit, Shell, Web, MCP, and Vision per agent. Pause risky writes or shell commands with inline Approve / Reject cards.',
    compareEyebrow: 'WHY SWITCHBOARD',
    compareTitle: 'One focused workspace instead of five scattered terminals.',
    beforeTitle: 'Without Switchboard',
    beforeItems: [
      'Switching from Claude to Codex means re-explaining the whole repo',
      'Copy-pasting MCP configs and prompt skills across every CLI tool',
      'Parallel agents clobbering the same Git working tree',
      'No visibility into diffs, approvals, or model reasoning levels',
    ],
    afterTitle: 'With Switchboard',
    afterItems: [
      '1-click Handoff carries full chat, Memory, Skills, and live Git diff',
      'Import Skills & MCP from any GitHub link — shared across all agents',
      '1-click Git Worktrees isolate every session on its own branch',
      'Inline Approve / Reject cards + real xterm.js PTY terminal built in',
    ],
    quickEyebrow: '100% LOCAL · SQLITE',
    quickTitle: 'Runs locally in 30 seconds.',
    quickSub: 'Your repository, local CLI logins, and API keys stay strictly on your machine. Zero cloud lock-in, zero telemetry.',
    finalTitle: 'Unify your coding agents.',
    finalSub: 'Open the live workspace now or clone Switchboard locally.',
    footerLeft: 'Switchboard — Local-first multi-agent developer workbench.',
  },
  id: {
    navProduct: 'Produk',
    navFeatures: 'Fitur',
    navQuickstart: 'Mulai Cepat',
    launch: 'Buka App',
    badge: 'WORKBENCH MULTI-AGENT LOKAL',
    heroLine1: 'Semua coding agent.',
    heroLine2: 'Satu workspace presisi.',
    heroSub:
      'Jalankan Claude Code, Command Code, Codex, Gemini CLI, OpenCode, Ollama, dan OpenRouter dalam satu ruang kerja true-black. Oper task di tengah jalan tanpa kehilangan konteks repo, Git diff, Skills, MCP, maupun Memory.',
    ctaPrimary: 'Buka Workspace',
    ctaCopy: 'Salin perintah',
    copied: 'Tersalin',
    worksWith: 'LANGSUNG PAKAI LANGGANAN CLI & API KEY YANG SUDAH KAMU PUNYA',
    bentoEyebrow: 'DIBUAT UNTUK KERJA HARIAN',
    bentoTitle: 'Semua yang dibutuhkan agent, tanpa ribet.',
    bentoSub: 'Kontrol interaktif langsung di dalam workspace — tanpa edit file config manual, tanpa ulang konteks tiap ganti model.',
    b1Tag: '01 · OPER AGENT MULUS',
    b1Title: 'Ganti agent di tengah task tanpa putus konteks.',
    b1Desc: 'Rancang di Claude Code, eksekusi pakai langganan Command Code, lalu review diff di Codex atau OpenRouter. Riwayat, Memory, Skills, dan diff ikut terbawa.',
    b2Tag: '02 · AUTO-MODEL & EFFORT',
    b2Title: 'Deteksi model otomatis & level reasoning.',
    b2Desc: 'Otomatis membaca /v1/models dan Ollama /api/tags. Atur effort dari low sampai max langsung di composer.',
    b3Tag: '03 · GITHUB SKILLS & NATIVE MCP',
    b3Title: 'Tempel link GitHub. Jalankan tool MCP asli.',
    b3Desc: 'Auto-impor SKILL.md dan config MCP. Client JSON-RPC 2.0 (stdio & SSE) mengeksekusi tool MCP langsung.',
    b4Tag: '04 · CAPABILITIES & APPROVAL',
    b4Title: 'Kontrol penuh atas izin tiap agent.',
    b4Desc: 'Atur Read, Edit, Shell, Web, MCP, dan Vision per agent. Mode Tanya Dulu mem-pause eksekusi dengan kartu Izinkan / Tolak.',
    compareEyebrow: 'KENAPA SWITCHBOARD',
    compareTitle: 'Satu ruang kerja tenang, bukan lima terminal berantakan.',
    beforeTitle: 'Tanpa Switchboard',
    beforeItems: [
      'Pindah dari Claude ke Codex harus jelasin ulang konteks repo dari nol',
      'Copy-paste config MCP dan prompt skills berulang di tiap CLI',
      'Dua agent jalan bareng saling menimpa file di branch yang sama',
      'Susah pantau diff, approval shell, dan level reasoning model',
    ],
    afterTitle: 'Dengan Switchboard',
    afterItems: [
      'Oper Agent 1 klik membawa riwayat, Memory, Skills, dan Git diff aktif',
      'Impor Skills & MCP dari link GitHub — otomatis dipakai semua agent',
      '1 klik Git Worktree mengisolasi tiap sesi ke branch terpisah',
      'Kartu Approval interaktif + terminal PTY xterm.js asli di Workbench',
    ],
    quickEyebrow: '100% LOKAL · SQLITE',
    quickTitle: 'Jalan lokal dalam 30 detik.',
    quickSub: 'Kode repo, login CLI lokal, dan API key tetap di mesin kamu. Tanpa cloud lock-in, tanpa telemetry.',
    finalTitle: 'Satukan semua agent kamu.',
    finalSub: 'Buka live workspace sekarang atau jalankan Switchboard di mesin lokalmu.',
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
    termOut: '$ git status -sb\n## agent/auth-refresh\n M packages/server/src/auth.ts',
  },
  {
    id: 'commandcode',
    name: 'Command Code',
    kind: 'CLI / ACP Plan',
    model: 'Auto (Plan)',
    step: 'Edit packages/server/src/auth.ts',
    meta: '+24 -6',
    log: 'Applied refresh token rotation and updated tests directly via your local Command Code subscription.',
    termOut: '$ cmd --headless -p "rotate refresh tokens"\n✓ Patched packages/server/src/auth.ts (+24 -6)',
  },
  {
    id: 'codex',
    name: 'Codex',
    kind: 'Local CLI',
    model: 'gpt-5-codex',
    step: 'Run pnpm test auth.spec.ts',
    meta: '14 passed',
    log: 'Verified all auth rotation assertions on isolated worktree branch agent/auth-refresh.',
    termOut: '$ pnpm test auth.spec.ts\n✓ rotates token family (12ms)\n✓ revokes replayed token (9ms)\n14 passed (0.84s)',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    kind: 'API · 466 models',
    model: 'claude-opus-4-1',
    step: 'MCP:github -> review_diff',
    meta: 'clean',
    log: 'Completed security audit across the worktree diff and saved conventions to workspace Memory.',
    termOut: '$ mcp call github/review_diff --branch agent/auth-refresh\n✓ 0 high-risk findings · ready to commit',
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

export const LandingPage: React.FC<LandingPageProps> = ({ onLaunchApp }) => {
  const [lang, setLang] = useState<Lang>('en');
  const [activeIdx, setActiveIdx] = useState(1);
  const [effort, setEffort] = useState<Effort>('high');
  const [demoTab, setDemoTab] = useState<DemoTab>('changes');
  const [approvalState, setApprovalState] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [copiedCmd, setCopiedCmd] = useState(false);

  // Interactive Bento capability toggles
  const [bentoCaps, setBentoCaps] = useState<Record<string, boolean>>({
    'Read Files': true,
    'Edit Files': true,
    'Run Shell': true,
    'Web Fetch': false,
    'MCP Tools': true,
    Vision: true,
  });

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
    <div className="min-h-screen bg-black text-[#ECECEC] selection:bg-[#262626] selection:text-white overflow-x-hidden relative">
      {/* Architectural dot-grid & soft top sheen (100% pure monochrome) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[620px] z-0"
        style={{
          backgroundImage: 'radial-gradient(rgba(255,255,255,0.11) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
          maskImage: 'radial-gradient(ellipse 75% 65% at 50% 0%, black 15%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse 75% 65% at 50% 0%, black 15%, transparent 75%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[360px] z-0"
        style={{
          background:
            'radial-gradient(ellipse 55% 40% at 50% -15%, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.02) 45%, transparent 75%)',
        }}
      />

      {/* Floating Pill Navbar */}
      <div className="sticky top-3 z-40 px-4">
        <header className="max-w-[860px] mx-auto h-[52px] px-3.5 rounded-full bg-[#080808]/85 backdrop-blur-xl border border-white/[0.09] shadow-[0_12px_40px_rgba(0,0,0,0.85)] flex items-center justify-between gap-4">
          <a href="#" className="flex items-center gap-2.5 pl-1">
            <span className="w-[26px] h-[26px] rounded-full bg-[#121212] border border-white/[0.12] grid place-items-center">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                <rect x="2" y="2.5" width="5" height="5" rx="1.2" stroke="#ECECEC" strokeWidth="1.5" />
                <rect x="9" y="8.5" width="5" height="5" rx="1.2" fill="#ECECEC" />
                <path d="M7 5H11.5V8.5M4.5 7.5V11H9" stroke="#7A7A7A" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </span>
            <span className="text-[13.5px] font-semibold tracking-[-0.02em]">Switchboard</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-[12.5px] text-[#8A8A8A]">
            <a href="#product" className="hover:text-white transition-colors">
              {t.navProduct}
            </a>
            <a href="#features" className="hover:text-white transition-colors">
              {t.navFeatures}
            </a>
            <a href="#quickstart" className="hover:text-white transition-colors">
              {t.navQuickstart}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-black border border-white/[0.08] rounded-full p-0.5 font-mono text-[10.5px]">
              {(['en', 'id'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2 py-0.5 rounded-full uppercase transition-colors ${
                    lang === code ? 'bg-[#1F1F1F] text-white' : 'text-[#666666] hover:text-[#CCCCCC]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onLaunchApp}
              className="h-[32px] px-3.5 rounded-full bg-[#F2F2F2] text-black text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-white transition-colors"
            >
              <span>{t.launch}</span>
              <ArrowRight size={12} />
            </button>
          </div>
        </header>
      </div>

      <main className="relative z-10">
        {/* Hero */}
        <section id="product" className="max-w-[1080px] mx-auto px-5 pt-20 sm:pt-28 pb-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0A0A0A] border border-white/[0.09] font-mono text-[10.5px] tracking-[0.08em] text-[#9A9A9A]">
            <span className="w-1.5 h-1.5 rounded-full bg-white" />
            <span>{t.badge}</span>
          </div>

          <h1
            className="mt-7 font-semibold tracking-[-0.045em] leading-[1.02]"
            style={{ fontSize: 'clamp(2.65rem, 6.2vw, 4.6rem)' }}
          >
            <span className="bg-gradient-to-b from-white via-[#F0F0F0] to-[#9A9A9A] bg-clip-text text-transparent">
              {t.heroLine1}
            </span>
            <br />
            <span className="bg-gradient-to-b from-[#9E9E9E] to-[#4A4A4A] bg-clip-text text-transparent">
              {t.heroLine2}
            </span>
          </h1>

          <p className="mt-6 mx-auto max-w-[610px] text-[15.5px] sm:text-[17px] leading-[1.68] text-[#8E8E8E]">
            {t.heroSub}
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onLaunchApp}
              className="h-[44px] px-6 rounded-full bg-[#F2F2F2] text-black text-[13.5px] font-semibold inline-flex items-center gap-2 hover:bg-white transition-all shadow-[0_0_40px_rgba(255,255,255,0.14)]"
            >
              <span>{t.ctaPrimary}</span>
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="h-[44px] px-5 rounded-full bg-[#0B0B0B] border border-white/[0.11] hover:border-white/[0.22] text-[13px] font-mono text-[#CCCCCC] inline-flex items-center gap-2 transition-colors"
            >
              {copiedCmd ? <Check size={14} /> : <Copy size={14} className="text-[#7A7A7A]" />}
              <span>{copiedCmd ? t.copied : t.ctaCopy}</span>
            </button>
          </div>

          {/* 3-Column Interactive Flagship App Frame */}
          <div className="mt-16 text-left rounded-[18px] p-[1px] bg-gradient-to-b from-white/[0.16] via-white/[0.06] to-white/[0.02] shadow-[0_40px_120px_rgba(0,0,0,0.95)]">
            <div className="rounded-[17px] bg-[#050505] overflow-hidden">
              {/* Top Window Bar */}
              <div className="h-[44px] px-4 border-b border-[#141414] flex items-center justify-between gap-3 bg-[#080808]">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#242424]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#242424]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#242424]" />
                  <span className="ml-2 font-mono text-[11.5px] text-[#7A7A7A]">switchboard — auth-refresh</span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[11px] text-[#7A7A7A]">
                  <GitBranch size={11} />
                  <span className="hidden sm:inline">agent/auth-refresh</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#141414] border border-white/[0.08] text-[#E5E5E5]">WT</span>
                </div>
              </div>

              {/* Interactive Agent & Effort Bar */}
              <div className="px-4 py-2.5 border-b border-[#141414] flex flex-wrap items-center justify-between gap-3 bg-black">
                <div className="flex flex-wrap items-center gap-1.5">
                  {AGENTS_SHOWCASE.map((ag, idx) => (
                    <button
                      key={ag.id}
                      type="button"
                      onClick={() => {
                        setActiveIdx(idx);
                        setApprovalState('pending');
                      }}
                      className={`h-[30px] px-2.5 rounded-[8px] border text-[12px] inline-flex items-center gap-2 transition-all ${
                        activeIdx === idx
                          ? 'bg-[#141414] border-white/[0.16] text-white'
                          : 'bg-transparent border-transparent text-[#7A7A7A] hover:text-[#D4D4D4] hover:bg-[#0B0B0B]'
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
                      className={`px-2 py-0.5 rounded-[6px] capitalize transition-colors ${
                        effort === lvl ? 'bg-[#181818] text-white border border-white/[0.14]' : 'text-[#666666] hover:text-[#AAAAAA]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3-Column Interior */}
              <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[340px]">
                {/* Mini Sidebar */}
                <div className="hidden lg:flex lg:col-span-2 flex-col gap-1.5 p-3 border-r border-[#141414] bg-[#060606] text-[11.5px]">
                  <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#555555] px-2 pt-1 pb-1">
                    Sessions
                  </div>
                  <div className="px-2 py-1.5 rounded-[6px] bg-[#141414] text-[#ECECEC] font-medium truncate">
                    Auth token rotation
                  </div>
                  <div className="px-2 py-1.5 rounded-[6px] text-[#666666] truncate">Fix PTY resize</div>
                  <div className="px-2 py-1.5 rounded-[6px] text-[#666666] truncate">Import MCP repo</div>
                  <div className="mt-auto pt-3 border-t border-[#141414] flex flex-col gap-1 font-mono text-[10.5px] text-[#666666] px-2">
                    <span className="flex justify-between">
                      <span>Skills</span>
                      <span className="text-[#9A9A9A]">4</span>
                    </span>
                    <span className="flex justify-between">
                      <span>MCP</span>
                      <span className="text-[#9A9A9A]">2</span>
                    </span>
                    <span className="flex justify-between">
                      <span>Memory</span>
                      <span className="text-[#9A9A9A]">3</span>
                    </span>
                  </div>
                </div>

                {/* Center Timeline */}
                <div className="lg:col-span-6 p-5 sm:p-6 bg-black flex flex-col gap-4 border-b lg:border-b-0 lg:border-r border-[#141414]">
                  <div className="self-end max-w-[88%] rounded-[12px] bg-[#0C0C0C] border border-[#1C1C1C] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#E5E5E5]">
                    Refactor JWT refresh rotation in <span className="font-mono text-[#BDBDBD]">@server/src/auth.ts</span> and run tests on an isolated worktree.
                  </div>

                  <div className="flex items-center gap-2.5 font-mono text-[10.5px] text-[#555555]">
                    <span className="h-px flex-1 bg-[#141414]" />
                    <span>
                      handoff → {current.name} · {current.model} · {effort}
                    </span>
                    <span className="h-px flex-1 bg-[#141414]" />
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      <AgentLogo logo={current.id} size={16} />
                      <span className="text-[13px] font-semibold text-white">{current.name}</span>
                      <span className="font-mono text-[11px] text-[#666666]">{current.kind}</span>
                    </div>

                    <div className="px-3 py-2 rounded-[8px] bg-[#080808] border border-[#161616] font-mono text-[11.5px] flex items-center justify-between gap-3">
                      <span className="text-[#D4D4D4] truncate">{current.step}</span>
                      <span className="text-[#666666] shrink-0">{current.meta}</span>
                    </div>

                    <p className="text-[13.5px] leading-relaxed text-[#B5B5B5]">{current.log}</p>
                  </div>

                  {/* Interactive Approval Card right inside the hero demo */}
                  <div className="mt-auto p-3 rounded-[10px] bg-[#0A0A0A] border border-[#222222] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[#ECECEC] flex items-center gap-1.5">
                        <ShieldCheck size={13} className="text-[#8E8E8E]" />
                        <span>Approval · run_shell</span>
                      </div>
                      <div className="font-mono text-[11px] text-[#7A7A7A] truncate">pnpm test auth.spec.ts</div>
                    </div>
                    {approvalState === 'pending' ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setApprovalState('rejected')}
                          className="px-2.5 py-1 rounded-[6px] bg-black border border-[#222222] text-[11px] text-[#8E8E8E] hover:text-white"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setApprovalState('approved');
                            setDemoTab('terminal');
                          }}
                          className="px-2.5 py-1 rounded-[6px] bg-[#EDEDED] text-black text-[11px] font-semibold hover:bg-white"
                        >
                          Approve
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#141414] border border-[#262626] text-[#CCCCCC]">
                        {approvalState === 'approved' ? 'approved ✓' : 'rejected'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right Interactive Workbench */}
                <div className="lg:col-span-4 p-4 sm:p-5 bg-[#060606] flex flex-col gap-3">
                  <div className="flex items-center gap-1 border-b border-[#141414] pb-2.5 font-mono text-[11px]">
                    {(
                      [
                        ['changes', 'Changes'],
                        ['terminal', 'Terminal (PTY)'],
                        ['mcp', 'MCP (2)'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setDemoTab(id)}
                        className={`px-2 py-1 rounded-[6px] transition-colors ${
                          demoTab === id ? 'bg-[#141414] text-white' : 'text-[#666666] hover:text-[#CCCCCC]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {demoTab === 'changes' && (
                    <pre className="flex-1 p-3 rounded-[9px] bg-black border border-[#151515] font-mono text-[11px] leading-[1.7] overflow-x-auto text-[#8A8A8A]">
{`@@ -42,5 +42,9 @@ rotateToken(id)
-  const token = signJwt(id);
-  return { token };
+  const prev = await db.revoke(id);
+  const token = signJwt(id, prev);
+  await db.saveRefresh(id, token);
+  return { token, rotated: true };`}
                    </pre>
                  )}

                  {demoTab === 'terminal' && (
                    <pre className="flex-1 p-3 rounded-[9px] bg-black border border-[#151515] font-mono text-[11px] leading-[1.7] overflow-x-auto text-[#CCCCCC]">
                      {current.termOut}
                      {approvalState === 'approved' ? '\n\n[approved] 14/14 specs passed ✓' : '\n_'}
                    </pre>
                  )}

                  {demoTab === 'mcp' && (
                    <div className="flex-1 flex flex-col gap-2 font-mono text-[11px]">
                      <div className="p-2.5 rounded-[8px] bg-black border border-[#161616]">
                        <div className="text-[#ECECEC]">server-filesystem</div>
                        <div className="text-[#666666] mt-0.5">stdio · 8 tools ready</div>
                      </div>
                      <div className="p-2.5 rounded-[8px] bg-black border border-[#161616]">
                        <div className="text-[#ECECEC]">github-mcp</div>
                        <div className="text-[#666666] mt-0.5">stdio · create_pr, review_diff</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Calm Borderless Agent Logo Strip */}
          <div className="mt-14 pt-6">
            <div className="font-mono text-[10.5px] tracking-[0.14em] text-[#555555] uppercase mb-6">
              {t.worksWith}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
              {LOGO_STRIP.map((item) => (
                <div key={item.logo} className="inline-flex items-center gap-2 text-[13.5px] text-[#9A9A9A] hover:text-white transition-colors">
                  <AgentLogo logo={item.logo} size={18} />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Interactive Visual Bento Grid */}
        <section id="features" className="border-t border-[#141414]">
          <div className="max-w-[1080px] mx-auto px-5 py-24">
            <div className="max-w-[580px]">
              <div className="font-mono text-[11px] tracking-[0.12em] text-[#666666] uppercase">{t.bentoEyebrow}</div>
              <h2 className="mt-3 text-[30px] sm:text-[40px] font-semibold tracking-[-0.035em] leading-[1.08]">
                {t.bentoTitle}
              </h2>
              <p className="mt-3.5 text-[15px] leading-relaxed text-[#8E8E8E]">{t.bentoSub}</p>
            </div>

            <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Bento 1: Handoff Visual */}
              <div className="lg:col-span-7 p-6 sm:p-7 rounded-[16px] bg-[#060606] border border-[#181818] flex flex-col justify-between gap-6">
                <div>
                  <div className="font-mono text-[10.5px] tracking-[0.1em] text-[#666666]">{t.b1Tag}</div>
                  <h3 className="mt-2 text-[19px] font-semibold tracking-[-0.02em] text-white">{t.b1Title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[#8E8E8E]">{t.b1Desc}</p>
                </div>

                {/* Visual Handoff Pipeline */}
                <div className="p-4 rounded-[12px] bg-black border border-[#161616] flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {[
                      { logo: 'claude', name: 'Claude Code', role: 'Plan' },
                      { logo: 'commandcode', name: 'Command Code', role: 'Build' },
                      { logo: 'codex', name: 'Codex', role: 'Verify' },
                    ].map((node, i) => (
                      <React.Fragment key={node.logo}>
                        <div className="flex items-center gap-2 px-3 py-2 rounded-[9px] bg-[#0A0A0A] border border-[#1E1E1E]">
                          <AgentLogo logo={node.logo} size={16} />
                          <div>
                            <div className="text-[12px] font-medium text-[#ECECEC]">{node.name}</div>
                            <div className="font-mono text-[10px] text-[#666666]">{node.role}</div>
                          </div>
                        </div>
                        {i < 2 && <ArrowRightLeft size={13} className="text-[#444444] hidden sm:block" />}
                      </React.Fragment>
                    ))}
                  </div>
                  <div className="pt-2.5 border-t border-[#141414] flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-[#7A7A7A]">
                    <Layers size={11} />
                    <span>Shared payload:</span>
                    <span className="px-2 py-0.5 rounded bg-[#0E0E0E] text-[#CCCCCC]">Memory</span>
                    <span className="px-2 py-0.5 rounded bg-[#0E0E0E] text-[#CCCCCC]">Git Diff</span>
                    <span className="px-2 py-0.5 rounded bg-[#0E0E0E] text-[#CCCCCC]">Active Skills</span>
                    <span className="px-2 py-0.5 rounded bg-[#0E0E0E] text-[#CCCCCC]">Worktree</span>
                  </div>
                </div>
              </div>

              {/* Bento 2: Models & Effort */}
              <div className="lg:col-span-5 p-6 sm:p-7 rounded-[16px] bg-[#060606] border border-[#181818] flex flex-col justify-between gap-6">
                <div>
                  <div className="font-mono text-[10.5px] tracking-[0.1em] text-[#666666]">{t.b2Tag}</div>
                  <h3 className="mt-2 text-[19px] font-semibold tracking-[-0.02em] text-white">{t.b2Title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[#8E8E8E]">{t.b2Desc}</p>
                </div>

                <div className="p-4 rounded-[12px] bg-black border border-[#161616] flex flex-col gap-2.5 font-mono text-[11.5px]">
                  <div className="flex items-center justify-between text-[#8E8E8E]">
                    <span>GET /v1/models</span>
                    <span className="text-[#CCCCCC]">466 live</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-[7px] bg-[#121212] border border-[#242424] text-white flex justify-between">
                    <span>claude-sonnet-4-5</span>
                    <span className="text-[#7A7A7A]">active</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-[7px] text-[#7A7A7A] flex justify-between">
                    <span>gpt-5-codex</span>
                    <span>CLI</span>
                  </div>
                  <div className="pt-2 border-t border-[#141414] grid grid-cols-4 gap-1">
                    {(['low', 'medium', 'high', 'max'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setEffort(lvl)}
                        className={`py-1 rounded-[6px] text-[10.5px] capitalize transition-colors ${
                          effort === lvl ? 'bg-[#EDEDED] text-black font-semibold' : 'bg-[#0C0C0C] text-[#7A7A7A] hover:text-white'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bento 3: GitHub Skills & Native MCP */}
              <div className="lg:col-span-5 p-6 sm:p-7 rounded-[16px] bg-[#060606] border border-[#181818] flex flex-col justify-between gap-6">
                <div>
                  <div className="font-mono text-[10.5px] tracking-[0.1em] text-[#666666]">{t.b3Tag}</div>
                  <h3 className="mt-2 text-[19px] font-semibold tracking-[-0.02em] text-white">{t.b3Title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[#8E8E8E]">{t.b3Desc}</p>
                </div>

                <div className="p-4 rounded-[12px] bg-black border border-[#161616] flex flex-col gap-3 font-mono text-[11px]">
                  <div className="px-2.5 py-2 rounded-[7px] bg-[#0A0A0A] border border-[#1F1F1F] text-[#9A9A9A] truncate flex items-center gap-2">
                    <Plug size={12} className="shrink-0 text-[#CCCCCC]" />
                    <span>github.com/modelcontextprotocol/servers</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {['read_file', 'write_file', 'list_directory', 'search_files'].map((tool) => (
                      <span
                        key={tool}
                        className="px-2 py-1 rounded-[6px] bg-[#0D0D0D] border border-[#1D1D1D] text-[#CCCCCC]"
                      >
                        {tool}
                      </span>
                    ))}
                  </div>
                  <div className="text-[10.5px] text-[#666666] flex items-center gap-1.5">
                    <FileCode2 size={11} />
                    <span>JSON-RPC 2.0 · stdio &amp; SSE verified</span>
                  </div>
                </div>
              </div>

              {/* Bento 4: Interactive Capabilities Matrix */}
              <div className="lg:col-span-7 p-6 sm:p-7 rounded-[16px] bg-[#060606] border border-[#181818] flex flex-col justify-between gap-6">
                <div>
                  <div className="font-mono text-[10.5px] tracking-[0.1em] text-[#666666]">{t.b4Tag}</div>
                  <h3 className="mt-2 text-[19px] font-semibold tracking-[-0.02em] text-white">{t.b4Title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[#8E8E8E]">{t.b4Desc}</p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {Object.entries(bentoCaps).map(([label, on]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setBentoCaps((prev) => ({ ...prev, [label]: !prev[label] }))}
                      className={`px-3 py-2.5 rounded-[9px] border text-left flex items-center justify-between transition-colors ${
                        on
                          ? 'bg-[#0F0F0F] border-white/[0.16] text-white'
                          : 'bg-black border-[#161616] text-[#666666] hover:text-[#9A9A9A]'
                      }`}
                    >
                      <span className="text-[12.5px] font-medium">{label}</span>
                      <span
                        className={`w-7 h-4 rounded-full p-0.5 flex items-center transition-colors ${
                          on ? 'bg-[#EDEDED] justify-end' : 'bg-[#1D1D1D] justify-start'
                        }`}
                      >
                        <span className={`w-3 h-3 rounded-full ${on ? 'bg-black' : 'bg-[#555555]'}`} />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Clean Before / After Comparison */}
        <section className="border-t border-[#141414] bg-[#040404]">
          <div className="max-w-[1080px] mx-auto px-5 py-24">
            <div className="max-w-[560px]">
              <div className="font-mono text-[11px] tracking-[0.12em] text-[#666666] uppercase">{t.compareEyebrow}</div>
              <h2 className="mt-3 text-[28px] sm:text-[36px] font-semibold tracking-[-0.035em] leading-[1.1]">
                {t.compareTitle}
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-6 sm:p-7 rounded-[14px] bg-black border border-[#161616] flex flex-col gap-4">
                <div className="font-mono text-[12px] text-[#666666]">{t.beforeTitle}</div>
                <ul className="flex flex-col gap-3">
                  {t.beforeItems.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-[13.5px] text-[#7A7A7A]">
                      <X size={15} className="mt-0.5 shrink-0 text-[#4A4A4A]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-6 sm:p-7 rounded-[14px] bg-[#090909] border border-white/[0.14] flex flex-col gap-4">
                <div className="font-mono text-[12px] text-white">{t.afterTitle}</div>
                <ul className="flex flex-col gap-3">
                  {t.afterItems.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-[13.5px] text-[#E0E0E0]">
                      <Check size={15} className="mt-0.5 shrink-0 text-white" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Local-First Quickstart */}
        <section id="quickstart" className="border-t border-[#141414]">
          <div className="max-w-[1080px] mx-auto px-5 py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.12em] text-[#666666] uppercase">
                <Lock size={11} />
                <span>{t.quickEyebrow}</span>
              </div>
              <h2 className="mt-3 text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-[1.12]">
                {t.quickTitle}
              </h2>
              <p className="mt-3.5 text-[14.5px] leading-relaxed text-[#8E8E8E]">{t.quickSub}</p>
            </div>

            <div className="lg:col-span-7 rounded-[14px] bg-[#050505] border border-[#1C1C1C] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#141414] flex items-center justify-between font-mono text-[11px] text-[#666666]">
                <span className="inline-flex items-center gap-1.5">
                  <Terminal size={12} /> bash
                </span>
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

        {/* Final Statement CTA */}
        <section className="border-t border-[#141414] bg-[#040404] relative overflow-hidden">
          <div className="max-w-[1080px] mx-auto px-5 py-24 text-center relative z-10">
            <h2 className="text-[32px] sm:text-[46px] font-semibold tracking-[-0.04em]">{t.finalTitle}</h2>
            <p className="mt-3 text-[15px] text-[#8E8E8E] max-w-[460px] mx-auto">{t.finalSub}</p>
            <div className="mt-8">
              <button
                type="button"
                onClick={onLaunchApp}
                className="h-[44px] px-6 rounded-full bg-[#F2F2F2] text-black text-[13.5px] font-semibold inline-flex items-center gap-2 hover:bg-white transition-all shadow-[0_0_40px_rgba(255,255,255,0.12)]"
              >
                <span>{t.ctaPrimary}</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none select-none text-center font-semibold tracking-[-0.06em] leading-none text-white/[0.03] -mb-6"
            style={{ fontSize: 'clamp(4rem, 15vw, 12rem)' }}
          >
            SWITCHBOARD
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#141414] bg-black">
        <div className="max-w-[1080px] mx-auto px-5 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-[12.5px] text-[#666666]">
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
