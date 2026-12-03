import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  Copy,
  FileCode2,
  Layers,
  Lock,
  Plug,
  Terminal,
  X,
} from 'lucide-react';
import { AgentLogo } from './AgentLogo';
import { HeroLiveDemo } from './HeroLiveDemo';
import { BrandMark } from './BrandMark';
import { CHANGELOG } from '../changelog';

interface LandingPageProps {
  onLaunchApp: () => void;
  view?: 'home' | 'changelog';
  onNavigate?: (view: 'home' | 'changelog') => void;
}

type Lang = 'en' | 'id';
type Effort = 'low' | 'medium' | 'high' | 'max';

const COPY = {
  en: {
    navProduct: 'Product',
    navFeatures: 'Bento',
    navQuickstart: 'Quickstart',
    navChangelog: 'Changelog',
    changelogTitle: 'Changelog',
    changelogSub: 'New features and fixes in every Switchboard release.',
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
    navChangelog: 'Changelog',
    changelogTitle: 'Changelog',
    changelogSub: 'Fitur baru dan perbaikan di setiap rilis Switchboard.',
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

const LOGO_STRIP = [
  { logo: 'claude', label: 'Claude Code' },
  { logo: 'commandcode', label: 'Command Code' },
  { logo: 'codex', label: 'Codex' },
  { logo: 'gemini', label: 'Gemini CLI' },
  { logo: 'opencode', label: 'OpenCode' },
  { logo: 'ollama', label: 'Ollama' },
  { logo: 'openrouter', label: 'OpenRouter' },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onLaunchApp, view = 'home', onNavigate }) => {
  const [lang, setLang] = useState<Lang>('en');
  const [effort, setEffort] = useState<Effort>('high');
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
  const quickstartCmd = 'npx switchboard-dev';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(quickstartCmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore
    }
  };

  const go = (e: React.MouseEvent, target: 'home' | 'changelog') => {
    if (!onNavigate) return;
    e.preventDefault();
    onNavigate(target);
    window.scrollTo(0, 0);
  };

  return (
    <div className="min-h-screen bg-black text-[#ECECEC] selection:bg-[#262626] selection:text-white overflow-x-clip relative">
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

      {/* Sticky Navbar */}
      <div className="sticky top-0 z-40 bg-black/80 backdrop-blur-xl border-b border-white/[0.07]">
        <header className="max-w-[1120px] mx-auto h-[56px] px-5 flex items-center justify-between gap-4">
          <a href="/" onClick={(e) => go(e, 'home')} className="flex items-center gap-2.5">
            <BrandMark size={26} className="shrink-0" />
            <span className="text-[13.5px] font-semibold tracking-[-0.02em]">Switchboard</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-[12.5px] text-[#8A8A8A]">
            <a href="/#product" className="hover:text-white transition-colors">
              {t.navProduct}
            </a>
            <a href="/#features" className="hover:text-white transition-colors">
              {t.navFeatures}
            </a>
            <a href="/#quickstart" className="hover:text-white transition-colors">
              {t.navQuickstart}
            </a>
            <a
              href="/changelog"
              onClick={(e) => go(e, 'changelog')}
              className={`transition-colors ${view === 'changelog' ? 'text-white' : 'hover:text-white'}`}
            >
              {t.navChangelog}
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-black border border-white/[0.08] rounded-[7px] p-0.5 font-mono text-[10.5px]">
              {(['en', 'id'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2 py-0.5 rounded-[5px] uppercase transition-colors ${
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
              className="h-[32px] px-3.5 rounded-[7px] bg-[#F2F2F2] text-black text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-white transition-colors"
            >
              <span>{t.launch}</span>
              <ArrowRight size={12} />
            </button>
          </div>
        </header>
      </div>

      <main className="relative z-10">
        {view === 'changelog' ? (
          <ChangelogView title={t.changelogTitle} sub={t.changelogSub} />
        ) : (
        <>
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

          {/* Living Animated 3-Column Switchboard Demo */}
          <HeroLiveDemo />

          {/* Calm Borderless Agent Logo Strip */}
          <div className="mt-14 pt-6">
            <div className="font-mono text-[10.5px] tracking-[0.14em] text-[#555555] uppercase mb-6">
              {t.worksWith}
            </div>
            <div
              className="sb-marquee overflow-hidden"
              style={{
                maskImage: 'linear-gradient(90deg, transparent, black 12%, black 88%, transparent)',
                WebkitMaskImage: 'linear-gradient(90deg, transparent, black 12%, black 88%, transparent)',
              }}
            >
              <div className="sb-marquee-track flex w-max">
                {[0, 1].map((copy) => (
                  <div key={copy} className="flex shrink-0 items-center" aria-hidden={copy === 1}>
                    {LOGO_STRIP.map((item) => (
                      <div
                        key={item.logo}
                        className="inline-flex items-center gap-2.5 pr-12 text-[14px] text-[#9A9A9A] hover:text-white transition-colors whitespace-nowrap"
                      >
                        <AgentLogo logo={item.logo} size={20} />
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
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
{`# Run instantly in any project directory (no git clone needed)
$ npx switchboard-dev

# Or install globally
$ npm i -g switchboard-dev
$ switchboard

  Switchboard — Every coding agent. One obsidian workbench.
  App URL   : http://localhost:4310/app`}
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
        </>
        )}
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

const renderInline = (text: string) =>
  text.split(/(`[^`]+`)/g).map((part, i) =>
    part.startsWith('`') ? (
      <code key={i} className="font-mono text-[0.92em] text-[#ECECEC] bg-[#111111] border border-[#1F1F1F] rounded px-1 py-px">
        {part.slice(1, -1)}
      </code>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );

const ChangelogView: React.FC<{ title: string; sub: string }> = ({ title, sub }) => (
  <section className="max-w-[760px] mx-auto px-5 pt-20 sm:pt-24 pb-24">
    <h1 className="text-[40px] sm:text-[48px] font-semibold tracking-[-0.04em] leading-none">{title}</h1>
    <p className="mt-4 text-[15px] text-[#8A8A8A]">{sub}</p>

    <div className="mt-14 flex flex-col">
      {CHANGELOG.map((release) => (
        <article
          key={release.version}
          className="grid sm:grid-cols-[140px_1fr] gap-4 sm:gap-10 py-10 border-t border-white/[0.07] first:border-t-0 first:pt-0"
        >
          <div className="sm:pt-1">
            <div className="font-mono text-[13px] text-white">v{release.version}</div>
            <div className="mt-1 font-mono text-[11.5px] text-[#555555]">{release.date}</div>
          </div>
          <div>
            <p className="text-[15.5px] text-[#DADADA] leading-relaxed">{renderInline(release.summary)}</p>
            <div className="mt-7 flex flex-col gap-7">
              {release.groups.map((group) => (
                <div key={group.title}>
                  <h3 className="font-mono text-[10.5px] tracking-[0.14em] uppercase text-[#666666]">{group.title}</h3>
                  <ul className="mt-3 flex flex-col gap-2">
                    {group.items.map((item) => (
                      <li key={item} className="flex gap-3 text-[14px] text-[#A8A8A8] leading-relaxed">
                        <span className="mt-[9px] w-1 h-1 rounded-full bg-[#4A4A4A] shrink-0" />
                        <span>{renderInline(item)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </article>
      ))}
    </div>
  </section>
);
