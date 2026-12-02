import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, FileText, Layers, Plug, Search, ShieldAlert, Terminal as TerminalIcon } from 'lucide-react';
import type { AgentConfig, Message, ToolStep } from '../types';
import { AgentLogo } from './AgentLogo';
import { MarkdownContent } from './MarkdownContent';

export interface PendingApproval {
  approvalId: string;
  toolName: string;
  summary: string;
  args: string;
}

interface TimelineProps {
  messages: Message[];
  agents: AgentConfig[];
  viewMode: 'chat' | 'cli';
  streaming: {
    active: boolean;
    agentId: string;
    text: string;
    steps: ToolStep[];
    cliLog: string;
  } | null;
  pendingApproval: PendingApproval | null;
  onResolveApproval: (approvalId: string, approved: boolean) => void;
  onQuickPrompt: (text: string) => void;
}

const StepRow: React.FC<{ step: ToolStep }> = ({ step }) => {
  const [open, setOpen] = useState(false);

  const icon =
    step.kind === 'read' ? (
      <FileText size={13} />
    ) : step.kind === 'search' ? (
      <Search size={13} />
    ) : step.kind === 'mcp' ? (
      <Plug size={13} />
    ) : step.kind === 'context' ? (
      <Layers size={13} />
    ) : (
      <TerminalIcon size={13} />
    );

  return (
    <div className={`rounded-[7px] border transition-colors ${open ? 'bg-[#060606] border-[#161616]' : 'border-transparent'}`}>
      <button
        type="button"
        onClick={() => step.output && setOpen((v) => !v)}
        className="w-full px-2.5 py-1.5 rounded-[7px] flex items-center justify-between gap-3 text-left hover:bg-[#0D0D0D] transition-colors"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span className="text-[#555555] shrink-0">{icon}</span>
          <span className="text-[12.5px] text-[#8E8E8E] shrink-0">{step.label}</span>
          <span className="font-mono text-[12px] text-[#ECECEC] truncate">{step.target}</span>
        </span>
        <span className="flex items-center gap-1.5 font-mono text-[11px] text-[#555555] shrink-0">
          {step.meta && <span>{step.meta}</span>}
          {step.output && (
            <ChevronRight size={12} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
          )}
        </span>
      </button>
      {open && step.output && (
        <pre className="px-3 py-2.5 border-t border-[#161616] font-mono text-[11.5px] leading-relaxed text-[#8E8E8E] whitespace-pre-wrap overflow-x-auto">
          {step.output}
        </pre>
      )}
    </div>
  );
};

export const Timeline: React.FC<TimelineProps> = ({
  messages,
  agents,
  viewMode,
  streaming,
  pendingApproval,
  onResolveApproval,
  onQuickPrompt,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const agentMap = new Map(agents.map((a) => [a.id, a]));

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, streaming?.text, streaming?.cliLog, viewMode]);

  if (viewMode === 'cli') {
    const combinedLogs = [
      ...messages.filter((m) => m.cliLog).map((m) => m.cliLog),
      streaming?.cliLog || '',
    ]
      .filter(Boolean)
      .join('\n');

    return (
      <div ref={scrollRef} className="flex-1 overflow-y-auto bg-black px-6 py-5 font-mono text-[12.5px] leading-relaxed text-[#CCCCCC]">
        {combinedLogs ? (
          <pre className="whitespace-pre-wrap break-words">{combinedLogs}</pre>
        ) : (
          <div className="text-[#555555]">
            [agent-hub:cli] Belum ada output CLI di sesi ini. Kirim instruksi dari composer di bawah untuk mulai streaming output mentah agent.
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-[680px] mx-auto flex flex-col gap-6">
        {messages.length === 0 && !streaming?.active && (
          <div className="py-16 flex flex-col items-start gap-5">
            <div className="flex items-center gap-2.5">
              {agents.slice(0, 5).map((a) => (
                <div
                  key={a.id}
                  title={a.name}
                  className="w-8 h-8 rounded-[8px] bg-[#0D0D0D] border border-[#161616] grid place-items-center"
                >
                  <AgentLogo logo={a.logo} size={16} />
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#ECECEC]">
                Mulai sesi dengan agent mana saja
              </h2>
              <p className="text-[13.5px] text-[#8E8E8E] max-w-[520px] leading-relaxed">
                Pilih Local CLI (Claude Code, Codex, Gemini CLI, OpenCode) atau API adapter di bawah. Skills, MCP Servers, dan Memory yang aktif ikut terbawa otomatis termasuk saat oper antar agent.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                'Audit struktur proyek ini dan jelaskan arsitekturnya',
                'Review perubahan git terbaru di branch ini',
                'Buat rencana refactor langkah demi langkah',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => onQuickPrompt(sample)}
                  className="px-3 py-1.5 rounded-[7px] bg-[#0D0D0D] border border-[#1F1F1F] hover:bg-[#141414] hover:border-[#2C2C2C] text-[12.5px] text-[#8E8E8E] hover:text-[#ECECEC] transition-colors text-left"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => {
          if (m.role === 'user') {
            return (
              <div
                key={m.id}
                className="self-end max-w-[82%] bg-[#0D0D0D] border border-[#1F1F1F] rounded-[14px] px-4 py-3 text-[14px] leading-relaxed text-[#ECECEC] whitespace-pre-wrap flex flex-col gap-2"
              >
                {m.attachments && m.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {m.attachments.map((img, i) => (
                      <img
                        key={i}
                        src={img.dataUrl}
                        alt={img.name}
                        className="max-h-[160px] rounded-[8px] border border-[#1F1F1F] object-cover"
                      />
                    ))}
                  </div>
                )}
                <span>{m.content}</span>
              </div>
            );
          }

          if (m.role === 'handoff') {
            const fromAg = m.fromAgentId ? agentMap.get(m.fromAgentId) : null;
            const toAg = m.agentId ? agentMap.get(m.agentId) : null;
            return (
              <div key={m.id} className="flex items-center gap-3 my-1">
                <div className="flex-1 h-px bg-[#161616]" />
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0D0D0D] border border-[#161616] text-[12px] text-[#8E8E8E]">
                  {fromAg && <AgentLogo logo={fromAg.logo} size={13} />}
                  <span>-&gt;</span>
                  {toAg && <AgentLogo logo={toAg.logo} size={13} />}
                  <span>{m.content}</span>
                </span>
                <div className="flex-1 h-px bg-[#161616]" />
              </div>
            );
          }

          const ag = m.agentId ? agentMap.get(m.agentId) : null;
          return (
            <div key={m.id} className="flex flex-col gap-3">
              <div className="flex items-center gap-2.5">
                <AgentLogo logo={ag?.logo} size={17} />
                <span className="text-[13.5px] font-semibold tracking-[-0.01em] text-[#ECECEC]">
                  {ag?.name || m.agentId || 'Agent'}
                </span>
                <span className="text-[12px] text-[#555555]">{ag?.kind === 'api' ? 'API' : 'Local CLI'}</span>
              </div>
              {m.steps.length > 0 && (
                <div className="flex flex-col gap-1">
                  {m.steps.map((s) => (
                    <StepRow key={s.id} step={s} />
                  ))}
                </div>
              )}
              <MarkdownContent content={m.content} />
            </div>
          );
        })}

        {streaming?.active && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <AgentLogo logo={agentMap.get(streaming.agentId)?.logo} size={17} />
              <span className="text-[13.5px] font-semibold text-[#ECECEC]">
                {agentMap.get(streaming.agentId)?.name || streaming.agentId}
              </span>
              <span className="text-[12px] text-[#555555]">menjalankan...</span>
            </div>
            {streaming.steps.length > 0 && (
              <div className="flex flex-col gap-1">
                {streaming.steps.map((s) => (
                  <StepRow key={s.id} step={s} />
                ))}
              </div>
            )}
            {streaming.text && <MarkdownContent content={streaming.text} />}
          </div>
        )}

        {pendingApproval && (
          <div className="p-4 rounded-[10px] bg-[#0D0D0D] border border-[#2C2C2C] flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#ECECEC]">
                <ShieldAlert size={15} className="text-[#8E8E8E]" />
                <span>Izin Eksekusi · {pendingApproval.toolName}</span>
              </div>
              <span className="font-mono text-[11px] text-[#8E8E8E]">{pendingApproval.summary}</span>
            </div>
            {pendingApproval.args && (
              <pre className="p-2.5 rounded-[7px] bg-black border border-[#161616] font-mono text-[11.5px] text-[#CCCCCC] overflow-x-auto max-h-[160px] whitespace-pre-wrap">
                {pendingApproval.args}
              </pre>
            )}
            <div className="flex items-center justify-end gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => onResolveApproval(pendingApproval.approvalId, false)}
                className="h-[30px] px-3 rounded-[6px] bg-black border border-[#1F1F1F] text-[12px] text-[#8E8E8E] hover:text-[#ECECEC] hover:border-[#2C2C2C]"
              >
                Tolak
              </button>
              <button
                type="button"
                onClick={() => onResolveApproval(pendingApproval.approvalId, true)}
                className="h-[30px] px-3.5 rounded-[6px] bg-[#EDEDED] text-black text-[12px] font-semibold hover:opacity-90"
              >
                Izinkan
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
