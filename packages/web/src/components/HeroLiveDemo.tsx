import React, { useEffect, useState } from 'react';
import { GitBranch, Pause, Play, RotateCcw, Send, ShieldCheck } from 'lucide-react';
import { AgentLogo } from './AgentLogo';

const PROMPT_TEXT = 'Refactor JWT refresh rotation in @server/src/auth.ts and verify on an isolated worktree.';
const CLAUDE_TEXT =
  'Mapped 3 middleware guards in auth.ts. Plan: revoke previous refresh token family, issue rotated token, and isolate edits on a new Git worktree.';
const CMD_TEXT =
  'Created worktree agent/auth-refresh and applied refresh rotation using your local Command Code plan (+24 -6). Handing off to Codex to run specs.';

const DIFF_LINES = [
  '@@ -42,5 +42,9 @@ export async function rotateToken(id) {',
  '-  const token = signJwt(id);',
  '-  return { token };',
  '+  const prev = await db.revokeFamily(id);',
  '+  const token = signJwt(id, { family: prev.id });',
  '+  await db.storeRefreshToken(id, token);',
  '+  return { token, rotated: true };',
  ' }',
];

const TERM_LINES = [
  '$ git worktree list | grep auth-refresh',
  '/workspace/.worktrees/auth-refresh  [agent/auth-refresh]',
  '$ pnpm test auth.spec.ts',
  '  ✓ rotates refresh token family (11ms)',
  '  ✓ revokes replayed token immediately (8ms)',
  '  ✓ preserves active session metadata (6ms)',
  'Test Files  1 passed (1) · 14 assertions in 0.84s',
];

// Total timeline duration: 15.5s (155 ticks @ 100ms)
const TOTAL_TICKS = 155;

export const HeroLiveDemo: React.FC = () => {
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [manualTab, setManualTab] = useState<'changes' | 'terminal' | 'mcp' | null>(null);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setTick((prev) => (prev + 1) % TOTAL_TICKS);
    }, 100);
    return () => window.clearInterval(id);
  }, [playing]);

  // Derived animation states from tick (0..154)
  // 0..22: typing prompt in composer
  // 23: prompt sent
  // 24..56: Claude Code reading & streaming plan
  // 57..96: Handoff to Command Code + Worktree + streaming diff
  // 97..114: Handoff to Codex + Approval card pending
  // 115..140: Auto-approved + Terminal PTY streaming test output
  // 141..154: Completed steady frame before clean loop

  const promptTyped =
    tick < 23 ? PROMPT_TEXT.slice(0, Math.min(PROMPT_TEXT.length, Math.floor((tick / 21) * PROMPT_TEXT.length))) : '';
  const promptSent = tick >= 23;

  const claudeActive = tick >= 25;
  const claudeStepDone = tick >= 32;
  const claudeStream =
    tick >= 32
      ? CLAUDE_TEXT.slice(0, Math.min(CLAUDE_TEXT.length, Math.floor(((tick - 32) / 22) * CLAUDE_TEXT.length)))
      : '';

  const cmdActive = tick >= 57;
  const worktreeReady = tick >= 61;
  const diffVisibleCount =
    tick >= 64 ? Math.min(DIFF_LINES.length, Math.floor(((tick - 64) / 22) * DIFF_LINES.length) + 1) : 0;
  const cmdStream =
    tick >= 68
      ? CMD_TEXT.slice(0, Math.min(CMD_TEXT.length, Math.floor(((tick - 68) / 24) * CMD_TEXT.length)))
      : '';

  const codexActive = tick >= 97;
  const approvalApproved = tick >= 115;
  const termVisibleCount =
    tick >= 116 ? Math.min(TERM_LINES.length, Math.floor(((tick - 116) / 20) * TERM_LINES.length) + 1) : 0;
  const allDone = tick >= 138;

  const activeAgent = codexActive
    ? { id: 'codex', name: 'Codex', model: 'gpt-5-codex', effort: 'high' }
    : cmdActive
      ? { id: 'commandcode', name: 'Command Code', model: 'Auto (Plan)', effort: 'high' }
      : { id: 'claude', name: 'Claude Code', model: 'claude-sonnet-4-5', effort: 'medium' };

  const autoTab: 'changes' | 'terminal' = tick >= 115 ? 'terminal' : 'changes';
  const activeTab = manualTab ?? autoTab;
  const progressPct = Math.min(100, (tick / (TOTAL_TICKS - 1)) * 100);

  return (
    <div className="mt-16 text-left rounded-[18px] p-[1px] bg-gradient-to-b from-white/[0.18] via-white/[0.06] to-white/[0.02] shadow-[0_40px_120px_rgba(0,0,0,0.95)]">
      <div className="rounded-[17px] bg-[#050505] overflow-hidden relative">
        {/* Live Progress Hairline */}
        <div className="h-[2px] w-full bg-[#111111]">
          <div
            className="h-full bg-[#ECECEC] transition-[width] duration-100 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Top Window Chrome */}
        <div className="h-[44px] px-4 border-b border-[#141414] flex items-center justify-between gap-3 bg-[#080808]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-[#242424] shrink-0" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#242424] shrink-0" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#242424] shrink-0" />
            <span className="ml-2 font-mono text-[11.5px] text-[#8E8E8E] truncate">
              switchboard — auth-refresh
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 ml-2 px-2 py-0.5 rounded-full bg-[#111111] border border-white/[0.07] font-mono text-[10px] text-[#CCCCCC]">
              <span className={`w-1.5 h-1.5 rounded-full ${playing ? 'bg-white animate-pulse' : 'bg-[#555555]'}`} />
              <span>{playing ? 'LIVE DEMO' : 'PAUSED'}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`hidden sm:flex items-center gap-1.5 font-mono text-[11px] px-2 py-0.5 rounded-[5px] border transition-colors ${
                worktreeReady
                  ? 'bg-[#141414] border-white/[0.15] text-white'
                  : 'bg-[#0C0C0C] border-[#1A1A1A] text-[#666666]'
              }`}
            >
              <GitBranch size={11} />
              <span>{worktreeReady ? 'agent/auth-refresh' : 'main'}</span>
              {worktreeReady && <span className="text-[9.5px] text-[#9A9A9A]">WT</span>}
            </div>

            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause demo' : 'Play demo'}
              className="w-[26px] h-[26px] rounded-[6px] bg-[#121212] border border-[#222222] grid place-items-center text-[#CCCCCC] hover:text-white"
            >
              {playing ? <Pause size={11} /> : <Play size={11} />}
            </button>
            <button
              type="button"
              onClick={() => {
                setManualTab(null);
                setTick(0);
                setPlaying(true);
              }}
              aria-label="Replay demo"
              className="w-[26px] h-[26px] rounded-[6px] bg-[#121212] border border-[#222222] grid place-items-center text-[#CCCCCC] hover:text-white"
            >
              <RotateCcw size={11} />
            </button>
          </div>
        </div>

        {/* Active Stage Strip (clickable to jump to any stage) */}
        <div className="px-4 py-2 border-b border-[#141414] flex flex-wrap items-center justify-between gap-2 bg-black">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'claude', name: 'Claude Code', startTick: 25, active: claudeActive && !cmdActive },
              { id: 'commandcode', name: 'Command Code', startTick: 57, active: cmdActive && !codexActive },
              { id: 'codex', name: 'Codex', startTick: 97, active: codexActive },
            ].map((ag) => (
              <button
                key={ag.id}
                type="button"
                onClick={() => {
                  setManualTab(null);
                  setTick(ag.startTick + 10);
                }}
                className={`h-[28px] px-2.5 rounded-[7px] border text-[11.5px] inline-flex items-center gap-1.5 transition-all ${
                  ag.active
                    ? 'bg-[#141414] border-white/[0.16] text-white'
                    : 'bg-transparent border-transparent text-[#666666] hover:text-[#CCCCCC]'
                }`}
              >
                <AgentLogo logo={ag.id} size={13} />
                <span className="font-medium">{ag.name}</span>
              </button>
            ))}
          </div>

          <div className="font-mono text-[11px] text-[#7A7A7A] flex items-center gap-2">
            <span>{activeAgent.model}</span>
            <span className="text-[#333333]">·</span>
            <span className="px-1.5 py-0.5 rounded bg-[#111111] border border-[#222222] text-[#D4D4D4]">
              effort: {activeAgent.effort}
            </span>
          </div>
        </div>

        {/* 3-Column Living Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[395px]">
          {/* Left Mini Sidebar */}
          <div className="hidden lg:flex lg:col-span-2 flex-col gap-1.5 p-3 border-r border-[#141414] bg-[#060606] text-[11.5px]">
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#555555] px-2 pt-1 pb-1">
              Sessions
            </div>
            <div className="px-2 py-1.5 rounded-[6px] bg-[#141414] text-[#ECECEC] font-medium flex items-center justify-between gap-1.5">
              <span className="truncate">Auth rotation</span>
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${allDone ? 'bg-[#666666]' : 'bg-white animate-pulse'}`} />
            </div>
            <div className="px-2 py-1.5 rounded-[6px] text-[#666666] truncate">Fix PTY resize</div>
            <div className="px-2 py-1.5 rounded-[6px] text-[#666666] truncate">Import MCP repo</div>

            <div className="mt-auto pt-3 border-t border-[#141414] flex flex-col gap-1.5 font-mono text-[10.5px] text-[#666666] px-2">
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

          {/* Center Timeline + Live Typing Composer */}
          <div className="lg:col-span-6 p-4 sm:p-5 bg-black flex flex-col justify-between gap-3 border-b lg:border-b-0 lg:border-r border-[#141414]">
            <div className="flex flex-col gap-3 min-h-[280px]">
              {/* User Message */}
              {promptSent ? (
                <div className="self-end max-w-[90%] rounded-[12px] bg-[#0D0D0D] border border-[#1E1E1E] px-3.5 py-2 text-[12.5px] leading-relaxed text-[#ECECEC]">
                  {PROMPT_TEXT}
                </div>
              ) : (
                <div className="my-auto py-8 text-center font-mono text-[11.5px] text-[#555555]">
                  Waiting for prompt...
                </div>
              )}

              {/* Claude Code Turn */}
              {claudeActive && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <AgentLogo logo="claude" size={14} />
                    <span className="text-[12.5px] font-semibold text-white">Claude Code</span>
                    <span className="font-mono text-[10.5px] text-[#666666]">claude-sonnet-4-5</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-[7px] bg-[#080808] border border-[#161616] font-mono text-[11px] flex items-center justify-between gap-2">
                    <span className="text-[#CCCCCC] truncate">Read packages/server/src/auth.ts</span>
                    <span className="text-[#666666] shrink-0">{claudeStepDone ? '142 lines' : 'reading...'}</span>
                  </div>
                  {claudeStream && (
                    <p className="text-[12.5px] leading-relaxed text-[#B5B5B5]">
                      {claudeStream}
                      {!cmdActive && claudeStream.length < CLAUDE_TEXT.length && (
                        <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-[#ECECEC] align-middle animate-pulse" />
                      )}
                    </p>
                  )}
                </div>
              )}

              {/* Handoff -> Command Code */}
              {cmdActive && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 font-mono text-[10px] text-[#666666]">
                    <span className="h-px flex-1 bg-[#161616]" />
                    <span>handoff → Command Code (Worktree)</span>
                    <span className="h-px flex-1 bg-[#161616]" />
                  </div>
                  <div className="flex items-center gap-2">
                    <AgentLogo logo="commandcode" size={14} />
                    <span className="text-[12.5px] font-semibold text-white">Command Code</span>
                    <span className="font-mono text-[10.5px] text-[#666666]">CLI / ACP Plan</span>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-[7px] bg-[#080808] border border-[#161616] font-mono text-[11px] flex items-center justify-between gap-2">
                    <span className="text-[#CCCCCC] truncate">Edit packages/server/src/auth.ts</span>
                    <span className="text-[#8E8E8E] shrink-0">+24 -6</span>
                  </div>
                  {cmdStream && (
                    <p className="text-[12.5px] leading-relaxed text-[#B5B5B5]">
                      {cmdStream}
                      {!codexActive && cmdStream.length < CMD_TEXT.length && (
                        <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-[#ECECEC] align-middle animate-pulse" />
                      )}
                    </p>
                  )}
                </div>
              )}

              {/* Handoff -> Codex + Approval Card */}
              {codexActive && (
                <div className="p-2.5 rounded-[9px] bg-[#0B0B0B] border border-[#242424] flex items-center justify-between gap-3">
                  <div className="min-w-0 flex items-center gap-2">
                    <AgentLogo logo="codex" size={14} />
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-medium text-[#ECECEC] flex items-center gap-1.5">
                        <ShieldCheck size={12} className="text-[#8E8E8E]" />
                        <span>Approval · run_shell</span>
                      </div>
                      <div className="font-mono text-[10.5px] text-[#7A7A7A] truncate">pnpm test auth.spec.ts</div>
                    </div>
                  </div>
                  {!approvalApproved ? (
                    <button
                      type="button"
                      onClick={() => setTick(115)}
                      className="px-2.5 py-1 rounded-[6px] bg-[#EDEDED] text-black text-[11px] font-semibold hover:bg-white shrink-0"
                    >
                      Approve
                    </button>
                  ) : (
                    <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-[#141414] border border-white/[0.12] text-[#ECECEC] shrink-0">
                      {allDone ? 'passed ✓' : 'running...'}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Live Composer Bar */}
            <div className="px-3 py-2 rounded-[10px] bg-[#0A0A0A] border border-[#1B1B1B] flex items-center justify-between gap-2">
              <div className="text-[12px] text-[#CCCCCC] truncate min-h-[18px] flex-1">
                {!promptSent ? (
                  <span>
                    {promptTyped}
                    <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-white align-middle animate-pulse" />
                  </span>
                ) : (
                  <span className="text-[#555555]">
                    {allDone ? 'Ready for next instruction or handoff...' : `${activeAgent.name} is working...`}
                  </span>
                )}
              </div>
              <span
                className={`w-6 h-6 rounded-[6px] grid place-items-center shrink-0 transition-colors ${
                  !promptSent && promptTyped.length > 0 ? 'bg-[#EDEDED] text-black' : 'bg-[#161616] text-[#666666]'
                }`}
              >
                <Send size={11} />
              </span>
            </div>
          </div>

          {/* Right Live Workbench */}
          <div className="lg:col-span-4 p-4 sm:p-5 bg-[#060606] flex flex-col gap-3">
            <div className="flex items-center gap-1 border-b border-[#141414] pb-2.5 font-mono text-[11px]">
              {(
                [
                  ['changes', diffVisibleCount > 0 ? 'Changes (1)' : 'Changes'],
                  ['terminal', 'Terminal (PTY)'],
                  ['mcp', 'MCP (2)'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setManualTab(id)}
                  className={`px-2 py-1 rounded-[6px] transition-colors ${
                    activeTab === id ? 'bg-[#141414] text-white' : 'text-[#666666] hover:text-[#CCCCCC]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === 'changes' && (
              <pre className="flex-1 p-3 rounded-[9px] bg-black border border-[#151515] font-mono text-[11px] leading-[1.7] overflow-x-auto text-[#8A8A8A]">
                {diffVisibleCount === 0 ? (
                  <span className="text-[#4A4A4A]">// Waiting for agent edits...</span>
                ) : (
                  DIFF_LINES.slice(0, diffVisibleCount).map((line, idx) => (
                    <div
                      key={idx}
                      className={
                        line.startsWith('+')
                          ? 'text-[#ECECEC]'
                          : line.startsWith('-')
                            ? 'text-[#666666] line-through'
                            : 'text-[#555555]'
                      }
                    >
                      {line}
                    </div>
                  ))
                )}
              </pre>
            )}

            {activeTab === 'terminal' && (
              <pre className="flex-1 p-3 rounded-[9px] bg-black border border-[#151515] font-mono text-[11px] leading-[1.7] overflow-x-auto text-[#CCCCCC]">
                {termVisibleCount === 0 ? (
                  <span className="text-[#555555]">$ _</span>
                ) : (
                  <>
                    {TERM_LINES.slice(0, termVisibleCount).join('\n')}
                    {!allDone && <span className="inline-block w-1.5 h-3 ml-1 bg-white align-middle animate-pulse" />}
                  </>
                )}
              </pre>
            )}

            {activeTab === 'mcp' && (
              <div className="flex-1 flex flex-col gap-2 font-mono text-[11px]">
                <div className="p-2.5 rounded-[8px] bg-black border border-[#161616]">
                  <div className="text-[#ECECEC]">server-filesystem</div>
                  <div className="text-[#666666] mt-0.5">stdio · 8 tools connected</div>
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
  );
};
