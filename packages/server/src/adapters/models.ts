import type { AgentConfig, ModelOption } from '../types.js';

const CLI_CURATED_MODELS: Record<string, ModelOption[]> = {
  'claude-cli': [
    { id: 'claude-sonnet-4-5', name: 'Claude Sonnet 4.5', provider: 'Anthropic CLI' },
    { id: 'claude-opus-4-1', name: 'Claude Opus 4.1', provider: 'Anthropic CLI' },
    { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', provider: 'Anthropic CLI' },
  ],
  'codex-cli': [
    { id: 'gpt-5.3-codex', name: 'GPT-5.3 Codex', provider: 'OpenAI CLI' },
    { id: 'gpt-5-codex', name: 'GPT-5 Codex', provider: 'OpenAI CLI' },
    { id: 'o4-mini', name: 'o4-mini', provider: 'OpenAI CLI' },
  ],
  'gemini-cli': [
    { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro', provider: 'Google CLI' },
    { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', provider: 'Google CLI' },
  ],
  'commandcode-cli': [
    { id: 'default', name: 'Auto (Command Code Plan)', provider: 'Command Code' },
    { id: 'claude-sonnet-4-5', name: 'Claude Sonnet 4.5', provider: 'Command Code' },
    { id: 'claude-opus-4-1', name: 'Claude Opus 4.1', provider: 'Command Code' },
    { id: 'gpt-5-codex', name: 'GPT-5 Codex', provider: 'Command Code' },
  ],
  'opencode-cli': [
    { id: 'default', name: 'Default OpenCode Config', provider: 'OpenCode' },
  ],
};

export async function fetchAvailableModels(agent: AgentConfig): Promise<{
  models: ModelOption[];
  source: 'live-api' | 'ollama' | 'curated';
  error?: string;
}> {
  if (agent.kind !== 'api') {
    const curated = CLI_CURATED_MODELS[agent.id] || [];
    const list = agent.model && !curated.some((m) => m.id === agent.model)
      ? [{ id: agent.model, name: agent.model, provider: agent.name }, ...curated]
      : curated;
    return { models: list, source: 'curated' };
  }

  const base = agent.baseUrl.replace(/\/+$/, '');
  if (!base) {
    return { models: [], source: 'live-api', error: 'Base URL belum diisi' };
  }

  // Try Ollama native /api/tags if localhost:11434
  if (base.includes('11434')) {
    try {
      const ollamaRoot = base.replace(/\/v1$/, '');
      const res = await fetch(`${ollamaRoot}/api/tags`, { signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const data = (await res.json()) as { models?: { name: string; details?: { parameter_size?: string } }[] };
        if (Array.isArray(data.models) && data.models.length > 0) {
          return {
            source: 'ollama',
            models: data.models.map((m) => ({
              id: m.name,
              name: m.details?.parameter_size ? `${m.name} (${m.details.parameter_size})` : m.name,
              provider: 'Ollama Local',
            })),
          };
        }
      }
    } catch {
      // fall through to OpenAI-compatible /models
    }
  }

  // OpenAI-compatible GET /models
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (agent.apiKey) headers.Authorization = `Bearer ${agent.apiKey}`;
    const res = await fetch(`${base}/models`, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return {
        models: agent.model ? [{ id: agent.model, name: agent.model }] : [],
        source: 'live-api',
        error: `HTTP ${res.status} dari ${base}/models${txt ? `: ${txt.slice(0, 120)}` : ''}`,
      };
    }
    const json = (await res.json()) as {
      data?: { id: string; name?: string; owned_by?: string; context_length?: number }[];
      models?: { id?: string; name?: string }[];
    };
    const rawList = Array.isArray(json.data)
      ? json.data
      : Array.isArray(json.models)
      ? json.models.map((m) => ({ id: m.id || m.name || '', name: m.name }))
      : [];

    const models: ModelOption[] = rawList
      .filter((m) => Boolean(m.id))
      .map((m) => ({
        id: m.id,
        name: m.name || m.id,
        provider: 'owned_by' in m ? m.owned_by : undefined,
        contextLength: 'context_length' in m ? m.context_length : undefined,
      }))
      .sort((a, b) => a.id.localeCompare(b.id));

    return { models, source: 'live-api' };
  } catch (err) {
    return {
      models: agent.model ? [{ id: agent.model, name: agent.model }] : [],
      source: 'live-api',
      error: err instanceof Error ? err.message : 'Gagal menghubungi endpoint /models',
    };
  }
}
