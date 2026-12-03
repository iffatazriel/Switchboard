import React from 'react';
import { ArrowRight, BookOpen, Clock, Plug, Radio } from 'lucide-react';
import type { ActiveSection } from '../types';

export const CUSTOMIZE_LABELS: Partial<Record<ActiveSection, string>> = {
  skills: 'Skills',
  mcp: 'MCP Servers',
  automations: 'Automations',
  channels: 'Channels',
};

const ITEMS: { id: ActiveSection; key: 'skills' | 'mcp' | 'automations' | 'channels'; icon: React.ReactNode; desc: string }[] = [
  {
    id: 'skills',
    key: 'skills',
    icon: <BookOpen size={18} />,
    desc: 'Instruksi reusable (SKILL.md) dan /slash command untuk semua agent.',
  },
  {
    id: 'mcp',
    key: 'mcp',
    icon: <Plug size={18} />,
    desc: 'Sambungkan tool eksternal lewat Model Context Protocol (stdio / HTTP).',
  },
  {
    id: 'automations',
    key: 'automations',
    icon: <Clock size={18} />,
    desc: 'Jadwalkan agent berjalan otomatis: interval, harian, atau cron.',
  },
  {
    id: 'channels',
    key: 'channels',
    icon: <Radio size={18} />,
    desc: 'Kirim & terima pesan lewat Telegram, Discord, Slack, atau Webhook.',
  },
];

export const CustomizeHub: React.FC<{
  counts: Record<'skills' | 'mcp' | 'automations' | 'channels', number>;
  onOpen: (section: ActiveSection) => void;
}> = ({ counts, onOpen }) => (
  <div className="flex-1 overflow-y-auto p-6">
    <div className="max-w-[780px] mx-auto flex flex-col gap-5">
      <div>
        <h1 className="text-[18px] font-semibold tracking-[-0.02em]">Customize</h1>
        <p className="text-[12.5px] text-[#8E8E8E] mt-0.5">Pilih apa yang mau lu atur.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {ITEMS.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={() => onOpen(it.id)}
            className="group text-left p-4 rounded-[12px] bg-[#0D0D0D] border border-[#1F1F1F] hover:border-[#2C2C2C] hover:bg-[#101010] transition-colors flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="w-9 h-9 rounded-[9px] bg-black border border-[#1F1F1F] grid place-items-center text-[#ECECEC]">
                {it.icon}
              </span>
              <span className="font-mono text-[11px] text-[#555555]">{counts[it.key]}</span>
            </div>
            <div>
              <div className="text-[14px] font-semibold text-[#ECECEC] inline-flex items-center gap-1.5">
                {CUSTOMIZE_LABELS[it.id]}
                <ArrowRight size={13} className="text-[#555555] group-hover:text-[#ECECEC] group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-[12px] text-[#7A7A7A] mt-1 leading-relaxed">{it.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  </div>
);
