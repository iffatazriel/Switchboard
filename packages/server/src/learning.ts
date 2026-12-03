import {
  addLearningSuggestion,
  getAllSettings,
  getLearningSuggestion,
  getSession,
  listLearningSuggestions,
  listMemoryEntries,
  listMessages,
  listSkills,
  updateLearningSuggestionStatus,
  upsertMemoryEntry,
  upsertSkill,
} from './db.js';
import type { LearningSuggestion, MemoryEntry, Skill } from './types.js';

export interface LearningSettings {
  autoMemoryEnabled: boolean;
  autoSkillEnabled: boolean;
  autoSaveLearnings: boolean;
}

export function getLearningSettings(): LearningSettings {
  const s = getAllSettings();
  return {
    autoMemoryEnabled: s.autoMemoryEnabled !== 'false',
    autoSkillEnabled: s.autoSkillEnabled !== 'false',
    autoSaveLearnings: s.autoSaveLearnings === 'true',
  };
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'auto-skill'
  );
}

function extractSentencesWithSignal(text: string): string[] {
  const lines = text
    .split(/\n+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 24 && l.length <= 280);

  const signalRe =
    /\b(selalu|jangan|pakai|gunakan|prefer|always|never|convention|aturan|architecture|arsitektur|penting|fixed|perbaiki|solusi|workaround|port|sqlite|pnpm|npm|env|token|branch|worktree|build|test|deploy)\b/i;

  return lines.filter((l) => signalRe.test(l) && !l.startsWith('```')).slice(0, 4);
}

/**
 * Hermes-inspired closed learning loop:
 * Extracts reusable Memory notes and Skill workflows from a session's conversation & tool steps.
 * Works deterministically offline with zero extra API cost.
 */
export function extractLearningsFromSession(
  sessionId: string,
  opts?: { force?: boolean }
): { created: LearningSuggestion[]; autoSaved: { memories: MemoryEntry[]; skills: Skill[] } } {
  const settings = getLearningSettings();
  if (!opts?.force && !settings.autoMemoryEnabled && !settings.autoSkillEnabled) {
    return { created: [], autoSaved: { memories: [], skills: [] } };
  }

  const session = getSession(sessionId);
  if (!session) return { created: [], autoSaved: { memories: [], skills: [] } };

  const messages = listMessages(sessionId).filter((m) => m.role === 'user' || m.role === 'agent');
  if (messages.length < 2) return { created: [], autoSaved: { memories: [], skills: [] } };

  const existingMemories = listMemoryEntries(session.workspaceId);
  const existingSkills = listSkills();
  const existingSuggestions = listLearningSuggestions();

  const existingTitles = new Set([
    ...existingMemories.map((m) => m.title.toLowerCase()),
    ...existingSuggestions.filter((s) => s.kind === 'memory').map((s) => s.title.toLowerCase()),
  ]);
  const existingSlugs = new Set([
    ...existingSkills.map((s) => s.slug.toLowerCase()),
    ...existingSuggestions.filter((s) => s.kind === 'skill').map((s) => s.slug.toLowerCase()),
  ]);

  const created: LearningSuggestion[] = [];
  const autoSaved: { memories: MemoryEntry[]; skills: Skill[] } = { memories: [], skills: [] };

  const recentMsgs = messages.slice(-6);
  const combinedUserText = recentMsgs
    .filter((m) => m.role === 'user')
    .map((m) => m.content)
    .join('\n');
  const combinedAgentText = recentMsgs
    .filter((m) => m.role === 'agent')
    .map((m) => m.content)
    .join('\n');

  // 1. Auto-Memory extraction
  if (opts?.force || settings.autoMemoryEnabled) {
    const signals = [
      ...extractSentencesWithSignal(combinedUserText),
      ...extractSentencesWithSignal(combinedAgentText),
    ].slice(0, 3);

    const lastUser = recentMsgs.filter((m) => m.role === 'user').slice(-1)[0];
    const lastAgent = recentMsgs.filter((m) => m.role === 'agent').slice(-1)[0];

    const memTitle = `Insight: ${session.title}`.slice(0, 72);
    const memBody =
      signals.length > 0
        ? signals.map((s) => `- ${s}`).join('\n')
        : lastUser && lastAgent
          ? `Konteks dari sesi "${session.title}":\n- Permintaan: ${lastUser.content.slice(0, 180)}\n- Ringkasan hasil: ${lastAgent.content.slice(0, 260)}`
          : '';

    if (memBody && !existingTitles.has(memTitle.toLowerCase())) {
      const suggestion = addLearningSuggestion({
        sessionId: session.id,
        workspaceId: session.workspaceId,
        kind: 'memory',
        title: memTitle,
        description: `Diekstrak otomatis dari sesi ${session.title}`,
        content: memBody,
        tags: `auto-memory,${session.branch || 'main'}`,
        status: settings.autoSaveLearnings ? 'accepted' : 'pending',
      });
      created.push(suggestion);

      if (settings.autoSaveLearnings) {
        autoSaved.memories.push(
          upsertMemoryEntry({
            scope: 'workspace',
            workspaceId: session.workspaceId,
            title: suggestion.title,
            content: suggestion.content,
            tags: suggestion.tags,
          })
        );
      }
    }
  }

  // 2. Auto-Skill extraction (when session has multi-step tool execution or detailed technical steps)
  if (opts?.force || settings.autoSkillEnabled) {
    const allSteps = recentMsgs.flatMap((m) => m.steps || []);
    const hasCodeBlock = /```[\s\S]{30,}```/.test(combinedAgentText);
    const hasNumberedSteps = /(?:^|\n)\s*1\.\s+.+\n\s*2\.\s+/m.test(combinedAgentText);

    if (opts?.force || allSteps.length >= 2 || hasCodeBlock || hasNumberedSteps) {
      const baseSlug = slugify(session.title);
      let candidateSlug = baseSlug;
      if (existingSlugs.has(candidateSlug)) {
        candidateSlug = `${baseSlug.slice(0, 26)}-${session.id.slice(-4)}`;
      }
      if (!existingSlugs.has(candidateSlug)) {
        const stepLines = allSteps
          .slice(0, 8)
          .map((st, i) => `${i + 1}. **${st.label}** (\`${st.target}\`)`)
          .join('\n');

        const skillContent = [
          `# ${session.title}`,
          '',
          'Workflow reusable hasil ekstraksi otomatis dari sesi Switchboard.',
          '',
          stepLines ? `## Langkah Eksekusi\n${stepLines}\n` : '',
          '## Panduan',
          combinedAgentText.slice(0, 700).trim(),
        ]
          .filter(Boolean)
          .join('\n');

        const suggestion = addLearningSuggestion({
          sessionId: session.id,
          workspaceId: session.workspaceId,
          kind: 'skill',
          title: `Workflow: ${session.title}`.slice(0, 68),
          slug: candidateSlug,
          description: `Skill otomatis dari pola kerja sesi "${session.title}"`,
          content: skillContent,
          tags: 'auto-skill',
          status: settings.autoSaveLearnings ? 'accepted' : 'pending',
        });
        created.push(suggestion);

        if (settings.autoSaveLearnings) {
          autoSaved.skills.push(
            upsertSkill({
              slug: suggestion.slug || candidateSlug,
              name: suggestion.title,
              description: suggestion.description,
              content: suggestion.content,
              enabled: true,
            })
          );
        }
      }
    }
  }

  return { created, autoSaved };
}

export function acceptLearningSuggestion(id: string): {
  ok: boolean;
  memory?: MemoryEntry;
  skill?: Skill;
} {
  const item = getLearningSuggestion(id);
  if (!item) return { ok: false };

  if (item.kind === 'memory') {
    const memory = upsertMemoryEntry({
      scope: item.workspaceId ? 'workspace' : 'global',
      workspaceId: item.workspaceId,
      title: item.title,
      content: item.content,
      tags: item.tags || 'auto-memory',
    });
    updateLearningSuggestionStatus(id, 'accepted');
    return { ok: true, memory };
  }

  const skill = upsertSkill({
    slug: item.slug || slugify(item.title),
    name: item.title,
    description: item.description,
    content: item.content,
    enabled: true,
  });
  updateLearningSuggestionStatus(id, 'accepted');
  return { ok: true, skill };
}

export function dismissLearningSuggestion(id: string): boolean {
  return updateLearningSuggestionStatus(id, 'dismissed');
}
