import {
  addMessage,
  createSession,
  getAgent,
  getAutomation,
  getChannel,
  getWorkspace,
  listAutomations,
  listMcpServers,
  listMemoryEntries,
  listSessions,
  listSkills,
  upsertAutomation,
} from './db.js';
import { runAgent, type StreamEvent } from './adapters/runner.js';
import { sendToChannel } from './channels.js';
import { extractLearningsFromSession } from './learning.js';
import type { AutomationJob, ScheduleKind } from './types.js';

function parseIntervalMs(expr: string): number {
  const clean = expr.trim().toLowerCase();
  const m = clean.match(/^(\d+)\s*(m|min|mins|h|hr|hrs|d|day|days)?$/);
  if (!m) return 60 * 60 * 1000;
  const val = Math.max(1, Number(m[1]));
  const unit = m[2] || 'm';
  if (unit.startsWith('d')) return val * 24 * 60 * 60 * 1000;
  if (unit.startsWith('h')) return val * 60 * 60 * 1000;
  return val * 60 * 1000;
}

function cronFieldMatches(field: string, value: number): boolean {
  const clean = field.trim();
  if (clean === '*') return true;
  if (clean.startsWith('*/')) {
    const step = Number(clean.slice(2));
    return Number.isFinite(step) && step > 0 && value % step === 0;
  }
  return clean.split(',').some((part) => {
    if (part.includes('-')) {
      const [a, b] = part.split('-').map(Number);
      return Number.isFinite(a) && Number.isFinite(b) && value >= a && value <= b;
    }
    return Number(part) === value;
  });
}

export function computeNextRunAt(kind: ScheduleKind, expr: string, from = new Date()): string {
  if (kind === 'interval') {
    return new Date(from.getTime() + parseIntervalMs(expr)).toISOString();
  }
  if (kind === 'daily') {
    const match = expr.trim().match(/^(\d{1,2}):(\d{2})$/);
    const hour = match ? Math.min(23, Math.max(0, Number(match[1]))) : 9;
    const min = match ? Math.min(59, Math.max(0, Number(match[2]))) : 0;
    const next = new Date(from.getTime());
    next.setSeconds(0, 0);
    next.setHours(hour, min, 0, 0);
    if (next.getTime() <= from.getTime()) {
      next.setDate(next.getDate() + 1);
    }
    return next.toISOString();
  }
  // 5-field cron: min hour dom mon dow (scan forward up to 7 days minute-by-minute)
  const parts = expr.trim().split(/\s+/);
  if (parts.length === 5) {
    const cursor = new Date(from.getTime() + 60_000);
    cursor.setSeconds(0, 0);
    const limit = 7 * 24 * 60;
    for (let i = 0; i < limit; i++) {
      if (
        cronFieldMatches(parts[0], cursor.getMinutes()) &&
        cronFieldMatches(parts[1], cursor.getHours()) &&
        cronFieldMatches(parts[2], cursor.getDate()) &&
        cronFieldMatches(parts[3], cursor.getMonth() + 1) &&
        cronFieldMatches(parts[4], cursor.getDay())
      ) {
        return cursor.toISOString();
      }
      cursor.setMinutes(cursor.getMinutes() + 1);
    }
  }
  return new Date(from.getTime() + 60 * 60 * 1000).toISOString();
}

const runningJobs = new Set<string>();

export async function runAutomationNow(
  jobId: string,
  broadcast: (event: StreamEvent) => void
): Promise<{ ok: boolean; job?: AutomationJob; output?: string; delivered?: boolean; error?: string }> {
  const job = getAutomation(jobId);
  if (!job) return { ok: false, error: 'Automation tidak ditemukan' };
  if (runningJobs.has(job.id)) return { ok: false, error: 'Automation sedang berjalan' };

  const ws = getWorkspace(job.workspaceId);
  const agent = getAgent(job.agentId);
  if (!ws || !agent) {
    const updated = upsertAutomation({
      ...job,
      lastRunAt: new Date().toISOString(),
      lastStatus: 'error',
      lastOutput: 'Workspace atau Agent tidak ditemukan.',
      nextRunAt: computeNextRunAt(job.scheduleKind, job.scheduleExpr),
    });
    return { ok: false, job: updated, error: 'Workspace atau Agent tidak ditemukan.' };
  }

  runningJobs.add(job.id);
  upsertAutomation({ ...job, lastStatus: 'running' });

  try {
    const sessionTitle = `Auto · ${job.name}`;
    let session = listSessions(ws.id).find((s) => s.title === sessionTitle);
    if (!session) {
      session = createSession({
        workspaceId: ws.id,
        title: sessionTitle,
        branch: 'main',
        agentId: agent.id,
      });
    }

    addMessage({
      sessionId: session.id,
      role: 'user',
      content: `[Automation · ${job.name}]\n${job.prompt}`,
    });

    const activeSkills = listSkills().filter((s) => s.enabled);
    const activeMcps = listMcpServers().filter((m) => m.enabled);
    const memories = listMemoryEntries(ws.id);

    const result = await runAgent({
      session: { ...session, permissionMode: 'full-auto' },
      workspacePath: ws.path,
      agent,
      prompt: job.prompt,
      includeDiff: true,
      history: [],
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

    let delivered = false;
    if (job.channelId) {
      const channel = getChannel(job.channelId);
      if (channel && channel.enabled) {
        const sendRes = await sendToChannel(channel, result.content, job.name);
        delivered = sendRes.ok;
      }
    }

    const updated = upsertAutomation({
      ...job,
      lastRunAt: new Date().toISOString(),
      lastStatus: 'ok',
      lastOutput: result.content.slice(0, 2000),
      nextRunAt: computeNextRunAt(job.scheduleKind, job.scheduleExpr),
    });

    return { ok: true, job: updated, output: result.content, delivered };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const updated = upsertAutomation({
      ...job,
      lastRunAt: new Date().toISOString(),
      lastStatus: 'error',
      lastOutput: msg,
      nextRunAt: computeNextRunAt(job.scheduleKind, job.scheduleExpr),
    });
    return { ok: false, job: updated, error: msg };
  } finally {
    runningJobs.delete(job.id);
  }
}

export function startAutomationScheduler(broadcast: (event: StreamEvent) => void): NodeJS.Timeout {
  return setInterval(() => {
    const nowMs = Date.now();
    const jobs = listAutomations().filter((j) => j.enabled && !runningJobs.has(j.id));
    for (const job of jobs) {
      if (!job.nextRunAt) {
        upsertAutomation({ ...job, nextRunAt: computeNextRunAt(job.scheduleKind, job.scheduleExpr) });
        continue;
      }
      if (new Date(job.nextRunAt).getTime() <= nowMs) {
        void runAutomationNow(job.id, broadcast);
      }
    }
  }, 30_000);
}
