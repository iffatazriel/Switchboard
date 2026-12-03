import {
  addMessage,
  createSession,
  getAgent,
  getChannel,
  getWorkspace,
  listChannels,
  listMcpServers,
  listMemoryEntries,
  listMessages,
  listSessions,
  listSkills,
  upsertChannel,
} from './db.js';
import { runAgent, type StreamEvent } from './adapters/runner.js';
import { extractLearningsFromSession } from './learning.js';
import type { ChannelConfig } from './types.js';

function chunkText(text: string, maxLen: number): string[] {
  const clean = text.trim() || '(empty response)';
  if (clean.length <= maxLen) return [clean];
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < clean.length) {
    chunks.push(clean.slice(cursor, cursor + maxLen));
    cursor += maxLen;
  }
  return chunks;
}

export async function sendToChannel(
  channel: ChannelConfig,
  text: string,
  title?: string
): Promise<{ ok: boolean; error?: string }> {
  const formatted = title ? `[Switchboard · ${title}]\n\n${text}` : text;
  const nowIso = new Date().toISOString();

  try {
    if (channel.kind === 'telegram') {
      if (!channel.botToken || !channel.chatId) {
        throw new Error('Telegram membutuhkan Bot Token dan Chat ID.');
      }
      for (const chunk of chunkText(formatted, 3900)) {
        const res = await fetch(`https://api.telegram.org/bot${channel.botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: channel.chatId,
            text: chunk,
            disable_web_page_preview: true,
          }),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw new Error(`Telegram HTTP ${res.status}: ${errText.slice(0, 180)}`);
        }
      }
    } else if (channel.kind === 'discord') {
      if (!channel.webhookUrl) throw new Error('Discord membutuhkan Webhook URL.');
      for (const chunk of chunkText(formatted, 1900)) {
        const res = await fetch(channel.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: chunk }),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw new Error(`Discord HTTP ${res.status}: ${errText.slice(0, 180)}`);
        }
      }
    } else if (channel.kind === 'slack') {
      if (!channel.webhookUrl) throw new Error('Slack membutuhkan Incoming Webhook URL.');
      const res = await fetch(channel.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: formatted.slice(0, 3800) }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Slack HTTP ${res.status}: ${errText.slice(0, 180)}`);
      }
    } else {
      if (!channel.webhookUrl) throw new Error('Webhook membutuhkan URL tujuan.');
      const res = await fetch(channel.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'switchboard',
          channel: channel.name,
          title: title || 'Switchboard Update',
          text,
          timestamp: nowIso,
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Webhook HTTP ${res.status}: ${errText.slice(0, 180)}`);
      }
    }

    upsertChannel({
      ...channel,
      lastActivityAt: nowIso,
      lastError: '',
    });
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    upsertChannel({
      ...channel,
      lastError: message,
    });
    return { ok: false, error: message };
  }
}

export async function testChannel(channelId: string): Promise<{ ok: boolean; error?: string }> {
  const channel = getChannel(channelId);
  if (!channel) return { ok: false, error: 'Channel tidak ditemukan' };
  return sendToChannel(channel, 'Switchboard channel terhubung dan siap menerima laporan / perintah.', 'Test Ping');
}

export async function handleInboundChannelMessage(
  channel: ChannelConfig,
  promptText: string,
  broadcast: (event: StreamEvent) => void,
  senderLabel?: string
): Promise<{ ok: boolean; reply: string; sessionId?: string; error?: string }> {
  const ws = getWorkspace(channel.workspaceId);
  const agent = getAgent(channel.agentId);
  if (!ws || !agent) {
    return { ok: false, reply: '', error: 'Workspace atau Agent channel tidak ditemukan.' };
  }

  const sessionTitle = `Channel · ${channel.name}`;
  let session = listSessions(ws.id).find((s) => s.title === sessionTitle);
  if (!session) {
    session = createSession({
      workspaceId: ws.id,
      title: sessionTitle,
      branch: 'main',
      agentId: agent.id,
    });
  }

  const priorMessages = listMessages(session.id);
  const decoratedPrompt = senderLabel ? `[${channel.kind.toUpperCase()} · ${senderLabel}] ${promptText}` : promptText;
  addMessage({
    sessionId: session.id,
    role: 'user',
    content: decoratedPrompt,
  });

  const activeSkills = listSkills().filter((s) => s.enabled && session.activeSkillIds.includes(s.id));
  const activeMcps = listMcpServers().filter((m) => m.enabled && session.activeMcpIds.includes(m.id));
  const memories = listMemoryEntries(ws.id);

  const result = await runAgent({
    session: { ...session, permissionMode: 'full-auto' },
    workspacePath: session.worktreePath || ws.path,
    agent,
    prompt: decoratedPrompt,
    includeDiff: true,
    history: priorMessages,
    skills: activeSkills,
    mcps: activeMcps,
    memories,
    onStream: broadcast,
  });

  addMessage({
    sessionId: session.id,
    role: 'agent',
    agentId: agent.id,
    content: result.content,
    steps: result.steps,
    cliLog: result.cliLog,
  });

  try {
    extractLearningsFromSession(session.id);
  } catch {
    // non-fatal
  }

  upsertChannel({
    ...channel,
    lastActivityAt: new Date().toISOString(),
    lastError: '',
  });

  if (channel.kind === 'telegram' && channel.botToken && channel.chatId) {
    await sendToChannel(channel, result.content);
  }

  return { ok: true, reply: result.content, sessionId: session.id };
}

// Lightweight Telegram Bot inbound poller
const telegramOffsets = new Map<string, number>();
let pollingBusy = false;

export function startChannelPolling(broadcast: (event: StreamEvent) => void): NodeJS.Timeout {
  return setInterval(async () => {
    if (pollingBusy) return;
    pollingBusy = true;
    try {
      const telegramChannels = listChannels().filter(
        (c) => c.enabled && c.inboundEnabled && c.kind === 'telegram' && c.botToken
      );
      for (const ch of telegramChannels) {
        try {
          const offset = telegramOffsets.get(ch.id) || 0;
          const res = await fetch(
            `https://api.telegram.org/bot${ch.botToken}/getUpdates?timeout=0&limit=5${offset ? `&offset=${offset}` : ''}`
          );
          if (!res.ok) continue;
          const data = (await res.json()) as {
            ok: boolean;
            result?: {
              update_id: number;
              message?: { chat?: { id: number | string }; from?: { username?: string; first_name?: string }; text?: string };
            }[];
          };
          if (!data.ok || !Array.isArray(data.result)) continue;

          for (const upd of data.result) {
            telegramOffsets.set(ch.id, upd.update_id + 1);
            const text = upd.message?.text?.trim();
            const incomingChatId = upd.message?.chat?.id ? String(upd.message.chat.id) : '';
            if (!text || !incomingChatId) continue;

            // Restrict to configured chatId if set; otherwise auto-bind first chat
            if (ch.chatId && ch.chatId !== incomingChatId) continue;
            const activeChannel = ch.chatId ? ch : upsertChannel({ ...ch, chatId: incomingChatId });
            const sender = upd.message?.from?.username || upd.message?.from?.first_name || 'telegram';

            await handleInboundChannelMessage(activeChannel, text, broadcast, sender);
          }
        } catch (err) {
          upsertChannel({
            ...ch,
            lastError: err instanceof Error ? err.message : String(err),
          });
        }
      }
    } finally {
      pollingBusy = false;
    }
  }, 5000);
}
