import React, { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Play,
  Plus,
  Radio,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api';
import type {
  AgentConfig,
  AutomationJob,
  ChannelConfig,
  ChannelKind,
  LearningSettings,
  LearningSuggestion,
  ScheduleKind,
  Workspace,
} from '../types';

export const LearningLoopPanel: React.FC<{
  settings: LearningSettings;
  suggestions: LearningSuggestion[];
  filterKind?: 'memory' | 'skill';
  onRefresh: () => void;
}> = ({ settings, suggestions, filterKind, onRefresh }) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const pending = suggestions.filter(
    (s) => s.status === 'pending' && (!filterKind || s.kind === filterKind)
  );

  const toggleSetting = async (key: keyof LearningSettings) => {
    await api.saveLearningSettings({ [key]: !settings[key] });
    onRefresh();
  };

  return (
    <div className="bg-[#080808] border border-[#181818] rounded-[12px] p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-[#ECECEC]" />
          <span className="text-[13px] font-semibold text-[#ECECEC]">
            Auto-Memory &amp; Auto-Skill Loop
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {(
            [
              ['autoMemoryEnabled', 'Auto-Memory'],
              ['autoSkillEnabled', 'Auto-Skill'],
              ['autoSaveLearnings', 'Auto-simpan'],
            ] as [keyof LearningSettings, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => toggleSetting(key)}
              className={`h-[26px] px-2.5 rounded-[6px] border text-[11.5px] transition-colors ${
                settings[key]
                  ? 'bg-[#171717] border-[#2C2C2C] text-[#ECECEC]'
                  : 'bg-black border-[#161616] text-[#666666] hover:text-[#CCCCCC]'
              }`}
            >
              {label}: {settings[key] ? 'ON' : 'OFF'}
            </button>
          ))}
        </div>
      </div>

      {pending.length === 0 ? (
        <div className="text-[12px] text-[#666666]">
          Belum ada usulan baru. Setelah sesi berjalan, Switchboard otomatis mengekstrak insight ke Memory dan pola kerja berulang ke Skill.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {pending.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-[9px] bg-black border border-[#1B1B1B] flex items-start justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#141414] border border-[#222222] text-[#CCCCCC]">
                    {item.kind}
                  </span>
                  <span className="text-[13px] font-medium text-[#ECECEC] truncate">{item.title}</span>
                  {item.slug && (
                    <span className="font-mono text-[11px] text-[#666666]">/{item.slug}</span>
                  )}
                </div>
                <pre className="mt-1.5 text-[11.5px] font-mono text-[#8E8E8E] whitespace-pre-wrap break-words max-h-[96px] overflow-y-auto">
                  {item.content}
                </pre>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={async () => {
                    setBusyId(item.id);
                    try {
                      await api.acceptLearningSuggestion(item.id);
                      onRefresh();
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="h-[28px] px-2.5 rounded-[7px] bg-[#EDEDED] text-black text-[11.5px] font-semibold inline-flex items-center gap-1 hover:opacity-90 disabled:opacity-40"
                >
                  <Check size={12} />
                  <span>Simpan</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={async () => {
                    setBusyId(item.id);
                    try {
                      await api.dismissLearningSuggestion(item.id);
                      onRefresh();
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  title="Abaikan"
                  className="w-[28px] h-[28px] rounded-[7px] border border-[#1F1F1F] text-[#7A7A7A] hover:text-[#ECECEC] hover:bg-[#141414] grid place-items-center"
                >
                  <X size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const AutomationsView: React.FC<{
  automations: AutomationJob[];
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  agents: AgentConfig[];
  channels: ChannelConfig[];
  onRefresh: () => void;
}> = ({ automations, workspaces, activeWorkspace, agents, channels, onRefresh }) => {
  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [scheduleKind, setScheduleKind] = useState<ScheduleKind>('interval');
  const [scheduleExpr, setScheduleExpr] = useState('60m');
  const [workspaceId, setWorkspaceId] = useState(activeWorkspace?.id || workspaces[0]?.id || '');
  const [agentId, setAgentId] = useState(agents[0]?.id || 'claude-cli');
  const [channelId, setChannelId] = useState('');
  const [runningId, setRunningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !prompt.trim()) return;
    await api.saveAutomation({
      name,
      prompt,
      scheduleKind,
      scheduleExpr,
      workspaceId: workspaceId || activeWorkspace?.id || workspaces[0]?.id,
      agentId,
      channelId: channelId || null,
      enabled: true,
    });
    setName('');
    setPrompt('');
    onRefresh();
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-7">
      <div className="max-w-[780px] mx-auto flex flex-col gap-6">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.02em] flex items-center gap-2">
            <Clock size={18} />
            <span>Automations</span>
          </h1>
          <p className="text-[13px] text-[#8E8E8E] mt-1">
            Jadwalkan agent untuk menjalankan audit, cek repo, tes, atau ringkasan berkala secara otomatis — hasilnya bisa langsung dikirim ke Channel (Telegram, Discord, Slack, Webhook).
          </p>
        </div>

        <form
          onSubmit={handleCreate}
          className="bg-[#080808] border border-[#181818] rounded-[12px] p-4 flex flex-col gap-3"
        >
          <div className="text-[12.5px] font-semibold text-[#ECECEC]">Buat Jadwal Baru</div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama otomasi (misal: Audit PR Harian)"
              className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-3 text-[12.5px] text-[#ECECEC] placeholder:text-[#555555] focus:outline-none focus:border-[#2C2C2C]"
            />
            <div className="flex gap-2">
              <select
                value={scheduleKind}
                onChange={(e) => {
                  const k = e.target.value as ScheduleKind;
                  setScheduleKind(k);
                  setScheduleExpr(k === 'interval' ? '60m' : k === 'daily' ? '09:00' : '0 9 * * 1-5');
                }}
                className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-2.5 text-[12px] text-[#ECECEC] focus:outline-none"
              >
                <option value="interval">Interval</option>
                <option value="daily">Harian (HH:MM)</option>
                <option value="cron">Cron (5 field)</option>
              </select>
              <input
                value={scheduleExpr}
                onChange={(e) => setScheduleExpr(e.target.value)}
                placeholder={scheduleKind === 'interval' ? '30m / 6h' : scheduleKind === 'daily' ? '09:00' : '0 9 * * *'}
                className="flex-1 h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-3 font-mono text-[12px] text-[#ECECEC] focus:outline-none focus:border-[#2C2C2C]"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-2.5">
            <select
              value={workspaceId || activeWorkspace?.id || ''}
              onChange={(e) => setWorkspaceId(e.target.value)}
              className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-2.5 text-[12px] text-[#ECECEC] focus:outline-none"
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  Repo: {w.name}
                </option>
              ))}
            </select>
            <select
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-2.5 text-[12px] text-[#ECECEC] focus:outline-none"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  Agent: {a.name}
                </option>
              ))}
            </select>
            <select
              value={channelId}
              onChange={(e) => setChannelId(e.target.value)}
              className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-2.5 text-[12px] text-[#ECECEC] focus:outline-none"
            >
              <option value="">Tanpa kirim channel</option>
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  Kirim ke: {ch.name} ({ch.kind})
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Instruksi yang akan dijalankan agent setiap jadwal tiba..."
            className="w-full bg-black border border-[#1F1F1F] rounded-[7px] p-2.5 text-[12.5px] text-[#ECECEC] placeholder:text-[#555555] focus:outline-none focus:border-[#2C2C2C]"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!name.trim() || !prompt.trim()}
              className="h-[32px] px-3.5 rounded-[7px] bg-[#EDEDED] text-black text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-30"
            >
              <Plus size={13} />
              <span>Simpan Otomasi</span>
            </button>
          </div>
        </form>

        {feedback && (
          <div className="px-3.5 py-2.5 rounded-[9px] bg-[#0D0D0D] border border-[#1F1F1F] text-[12px] font-mono text-[#CCCCCC]">
            {feedback}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          {automations.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[#555555] border border-dashed border-[#1A1A1A] rounded-[12px]">
              Belum ada otomasi terjadwal.
            </div>
          ) : (
            automations.map((job) => {
              const ag = agents.find((a) => a.id === job.agentId);
              const ch = channels.find((c) => c.id === job.channelId);
              return (
                <div
                  key={job.id}
                  className="p-4 rounded-[12px] bg-[#080808] border border-[#181818] flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14px] font-semibold text-[#ECECEC]">{job.name}</span>
                        <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-[#141414] border border-[#222222] text-[#CCCCCC]">
                          {job.scheduleKind}: {job.scheduleExpr}
                        </span>
                        <span className="font-mono text-[10.5px] text-[#666666]">
                          {ag?.name || job.agentId}
                        </span>
                        {ch && (
                          <span className="font-mono text-[10.5px] text-[#8E8E8E]">→ {ch.name}</span>
                        )}
                      </div>
                      <p className="text-[12.5px] text-[#8E8E8E] mt-1">{job.prompt}</p>
                      <div className="text-[11px] font-mono text-[#555555] mt-1.5 flex items-center gap-3 flex-wrap">
                        <span>Status: {job.lastStatus}</span>
                        {job.nextRunAt && <span>Next: {new Date(job.nextRunAt).toLocaleString()}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.saveAutomation({ ...job, enabled: !job.enabled });
                          onRefresh();
                        }}
                        className={`h-[28px] px-2.5 rounded-[7px] border text-[11.5px] ${
                          job.enabled
                            ? 'bg-[#161616] border-[#2C2C2C] text-[#ECECEC]'
                            : 'bg-black border-[#1A1A1A] text-[#666666]'
                        }`}
                      >
                        {job.enabled ? 'Aktif' : 'Pause'}
                      </button>
                      <button
                        type="button"
                        disabled={runningId === job.id}
                        onClick={async () => {
                          setRunningId(job.id);
                          setFeedback('');
                          try {
                            const res = await api.runAutomationNow(job.id);
                            setFeedback(
                              res.ok
                                ? `Otomasi "${job.name}" selesai dijalankan${res.delivered ? ' & terkirim ke channel' : ''}.`
                                : `Gagal: ${res.error || 'unknown'}`
                            );
                            onRefresh();
                          } catch (err) {
                            setFeedback(err instanceof Error ? err.message : String(err));
                          } finally {
                            setRunningId(null);
                          }
                        }}
                        title="Jalankan sekarang"
                        className="h-[28px] px-2.5 rounded-[7px] bg-[#EDEDED] text-black text-[11.5px] font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <Play size={11} fill="currentColor" />
                        <span>{runningId === job.id ? 'Jalan...' : 'Run'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteAutomation(job.id);
                          onRefresh();
                        }}
                        aria-label="Hapus otomasi"
                        className="w-[28px] h-[28px] rounded-[7px] border border-[#1F1F1F] text-[#666666] hover:text-[#ECECEC] grid place-items-center"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  {job.lastOutput && (
                    <pre className="p-2.5 rounded-[8px] bg-black border border-[#141414] font-mono text-[11px] text-[#8E8E8E] whitespace-pre-wrap max-h-[120px] overflow-y-auto">
                      {job.lastOutput}
                    </pre>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export const ChannelsView: React.FC<{
  channels: ChannelConfig[];
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  agents: AgentConfig[];
  onRefresh: () => void;
}> = ({ channels, workspaces, activeWorkspace, agents, onRefresh }) => {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ChannelKind>('telegram');
  const [botToken, setBotToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [workspaceId, setWorkspaceId] = useState(activeWorkspace?.id || workspaces[0]?.id || '');
  const [agentId, setAgentId] = useState(agents[0]?.id || 'claude-cli');
  const [inboundEnabled, setInboundEnabled] = useState(true);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await api.saveChannel({
      name,
      kind,
      botToken: kind === 'telegram' ? botToken : '',
      chatId: kind === 'telegram' ? chatId : '',
      webhookUrl: kind !== 'telegram' ? webhookUrl : '',
      workspaceId: workspaceId || activeWorkspace?.id || workspaces[0]?.id,
      agentId,
      enabled: true,
      inboundEnabled: kind === 'telegram' ? inboundEnabled : false,
    });
    setName('');
    setBotToken('');
    setChatId('');
    setWebhookUrl('');
    onRefresh();
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-7">
      <div className="max-w-[780px] mx-auto flex flex-col gap-6">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.02em] flex items-center gap-2">
            <Radio size={18} />
            <span>Channels Gateway</span>
          </h1>
          <p className="text-[13px] text-[#8E8E8E] mt-1">
            Hubungkan Switchboard ke **Telegram Bot** (2 arah: chat dari HP langsung jalanin agent lokal), **Discord**, **Slack**, atau **Webhook** kustom untuk kirim hasil otomasi &amp; terima trigger eksternal.
          </p>
        </div>

        <form
          onSubmit={handleCreate}
          className="bg-[#080808] border border-[#181818] rounded-[12px] p-4 flex flex-col gap-3"
        >
          <div className="text-[12.5px] font-semibold text-[#ECECEC]">Tambah Channel Baru</div>
          <div className="grid sm:grid-cols-2 gap-2.5">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama channel (misal: Telegram Dev Bot)"
              className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-3 text-[12.5px] text-[#ECECEC] placeholder:text-[#555555] focus:outline-none focus:border-[#2C2C2C]"
            />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as ChannelKind)}
              className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-2.5 text-[12.5px] text-[#ECECEC] focus:outline-none"
            >
              <option value="telegram">Telegram Bot (2-Way + Notifikasi)</option>
              <option value="discord">Discord Webhook</option>
              <option value="slack">Slack Incoming Webhook</option>
              <option value="webhook">Generic JSON Webhook</option>
            </select>
          </div>

          {kind === 'telegram' ? (
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input
                type="password"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder="Telegram Bot Token (dari @BotFather)"
                className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-3 font-mono text-[12px] text-[#ECECEC] placeholder:text-[#555555] focus:outline-none focus:border-[#2C2C2C]"
              />
              <input
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="Chat ID (opsional — auto-bind saat chat pertama)"
                className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-3 font-mono text-[12px] text-[#ECECEC] placeholder:text-[#555555] focus:outline-none focus:border-[#2C2C2C]"
              />
            </div>
          ) : (
            <input
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder={
                kind === 'discord'
                  ? 'https://discord.com/api/webhooks/...'
                  : kind === 'slack'
                    ? 'https://hooks.slack.com/services/...'
                    : 'https://your-endpoint.example/webhook'
              }
              className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-3 font-mono text-[12px] text-[#ECECEC] placeholder:text-[#555555] focus:outline-none focus:border-[#2C2C2C]"
            />
          )}

          <div className="grid sm:grid-cols-2 gap-2.5">
            <select
              value={workspaceId || activeWorkspace?.id || ''}
              onChange={(e) => setWorkspaceId(e.target.value)}
              className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-2.5 text-[12px] text-[#ECECEC] focus:outline-none"
            >
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  Repo: {w.name}
                </option>
              ))}
            </select>
            <select
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              className="h-[34px] bg-black border border-[#1F1F1F] rounded-[7px] px-2.5 text-[12px] text-[#ECECEC] focus:outline-none"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  Agent: {a.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            {kind === 'telegram' ? (
              <label className="inline-flex items-center gap-2 text-[12px] text-[#CCCCCC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={inboundEnabled}
                  onChange={(e) => setInboundEnabled(e.target.checked)}
                  className="accent-[#EDEDED]"
                />
                <span>Aktifkan polling 2-arah (balas pesan masuk dari Telegram)</span>
              </label>
            ) : (
              <span className="text-[11.5px] text-[#666666]">
                Endpoint inbound HTTP otomatis tersedia setelah channel disimpan.
              </span>
            )}
            <button
              type="submit"
              disabled={!name.trim()}
              className="h-[32px] px-3.5 rounded-[7px] bg-[#EDEDED] text-black text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-30"
            >
              <Plus size={13} />
              <span>Simpan Channel</span>
            </button>
          </div>
        </form>

        {feedback && (
          <div className="px-3.5 py-2.5 rounded-[9px] bg-[#0D0D0D] border border-[#1F1F1F] text-[12px] font-mono text-[#CCCCCC]">
            {feedback}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          {channels.length === 0 ? (
            <div className="py-10 text-center text-[13px] text-[#555555] border border-dashed border-[#1A1A1A] rounded-[12px]">
              Belum ada channel terhubung.
            </div>
          ) : (
            channels.map((ch) => {
              const inboundUrl = `${window.location.origin}/api/channels/${ch.id}/inbound`;
              return (
                <div
                  key={ch.id}
                  className="p-4 rounded-[12px] bg-[#080808] border border-[#181818] flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14px] font-semibold text-[#ECECEC]">{ch.name}</span>
                        <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-[#141414] border border-[#222222] text-[#CCCCCC]">
                          {ch.kind}
                        </span>
                        {ch.inboundEnabled && ch.kind === 'telegram' && (
                          <span className="font-mono text-[10px] text-[#8E8E8E]">2-way polling</span>
                        )}
                      </div>
                      <div className="text-[11.5px] font-mono text-[#666666] mt-1 truncate">
                        {ch.kind === 'telegram'
                          ? `Chat ID: ${ch.chatId || '(menunggu pesan pertama)'}`
                          : ch.webhookUrl || '(belum ada webhook URL)'}
                      </div>
                      {ch.lastError && (
                        <div className="text-[11px] font-mono text-[#F2A7A7] mt-1">{ch.lastError}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.saveChannel({ ...ch, enabled: !ch.enabled });
                          onRefresh();
                        }}
                        className={`h-[28px] px-2.5 rounded-[7px] border text-[11.5px] ${
                          ch.enabled
                            ? 'bg-[#161616] border-[#2C2C2C] text-[#ECECEC]'
                            : 'bg-black border-[#1A1A1A] text-[#666666]'
                        }`}
                      >
                        {ch.enabled ? 'Aktif' : 'Off'}
                      </button>
                      <button
                        type="button"
                        disabled={testingId === ch.id}
                        onClick={async () => {
                          setTestingId(ch.id);
                          setFeedback('');
                          try {
                            const res = await api.testChannel(ch.id);
                            setFeedback(
                              res.ok
                                ? `Test ping terkirim ke "${ch.name}" ✓`
                                : `Gagal kirim ke "${ch.name}": ${res.error || 'unknown'}`
                            );
                            onRefresh();
                          } catch (err) {
                            setFeedback(err instanceof Error ? err.message : String(err));
                          } finally {
                            setTestingId(null);
                          }
                        }}
                        className="h-[28px] px-2.5 rounded-[7px] bg-[#141414] border border-[#242424] text-[#ECECEC] text-[11.5px] inline-flex items-center gap-1 hover:bg-[#1C1C1C]"
                      >
                        <Send size={11} />
                        <span>{testingId === ch.id ? 'Kirim...' : 'Tes'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteChannel(ch.id);
                          onRefresh();
                        }}
                        aria-label="Hapus channel"
                        className="w-[28px] h-[28px] rounded-[7px] border border-[#1F1F1F] text-[#666666] hover:text-[#ECECEC] grid place-items-center"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Inbound HTTP trigger URL */}
                  <div className="px-2.5 py-1.5 rounded-[7px] bg-black border border-[#141414] flex items-center justify-between gap-2">
                    <span
                      className="font-mono text-[10.5px] text-[#666666] truncate"
                      title="Wajib header X-Switchboard-Token (isi dari ~/.switchboard/auth-token)"
                    >
                      POST {inboundUrl} · header X-Switchboard-Token
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(inboundUrl);
                          setCopiedId(ch.id);
                          setTimeout(() => setCopiedId(null), 1500);
                        } catch {
                          // ignore
                        }
                      }}
                      className="text-[11px] text-[#8E8E8E] hover:text-[#ECECEC] inline-flex items-center gap-1 shrink-0"
                    >
                      {copiedId === ch.id ? <Check size={11} /> : <Copy size={11} />}
                      <span>{copiedId === ch.id ? 'Disalin' : 'Salin'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
