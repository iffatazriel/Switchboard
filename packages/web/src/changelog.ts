export interface ChangelogGroup {
  title: string;
  items: string[];
}

export interface ChangelogRelease {
  version: string;
  date: string;
  summary: string;
  groups: ChangelogGroup[];
}

// Keep in sync with CHANGELOG.md
export const CHANGELOG: ChangelogRelease[] = [
  {
    version: '0.1.3',
    date: '2026-12-04',
    summary: 'Real terminal and interactive agents.',
    groups: [
      {
        title: 'Added',
        items: [
          'Real terminal on every OS: native PTY via `node-pty` (ConPTY on Windows), with colors, arrow keys, history, autocomplete, and resize.',
          "Run Claude Code, Codex, Gemini CLI, Command Code, or OpenCode interactively inside the Workbench terminal, in the session's worktree.",
          'Multiple terminal tabs per session. Terminals keep running when you switch tabs, sessions, or reload the page.',
        ],
      },
      {
        title: 'Changed',
        items: [
          'Windows terminal defaults to PowerShell (or the shell set in Settings).',
        ],
      },
    ],
  },
  {
    version: '0.1.2',
    date: '2026-12-04',
    summary: 'More Windows fixes.',
    groups: [
      {
        title: 'Fixed',
        items: [
          'The daemon no longer crashes when it cannot open the browser (`spawn cmd ENOENT`); it prints the URL instead.',
          'Agent detection uses the full path to `where.exe`.',
        ],
      },
    ],
  },
  {
    version: '0.1.1',
    date: '2026-12-04',
    summary: 'Windows fixes.',
    groups: [
      {
        title: 'Fixed',
        items: [
          '`npx switchboard-dev` crashed on Windows with `ERR_UNSUPPORTED_ESM_URL_SCHEME`.',
          'CLI agents and MCP servers installed as `.cmd` shims (Claude Code, Codex, `npx`, and others) now start on Windows.',
          'Terminal opens on Windows using `cmd.exe` (or the shell set in Settings) instead of crashing the daemon.',
        ],
      },
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-03',
    summary: 'First public release. Install with `npx switchboard-dev`, no clone needed.',
    groups: [
      {
        title: 'Agents',
        items: [
          'Local CLI agents: Claude Code, Codex, Gemini CLI, Command Code, OpenCode, plus any custom CLI.',
          'API agents: OpenRouter, Ollama, and OpenAI-compatible endpoints with live model lists.',
          'Hand off a session to another agent with history, Memory, Skills, MCP, and diffs.',
          'Reasoning effort (low / medium / high / max), per-agent capabilities, and inline approvals.',
        ],
      },
      {
        title: 'Workspace',
        items: [
          'Git Worktree per session, real PTY terminal, and a Changes panel with commit and push.',
          'GitHub: connect with gh CLI, token, or browser login; clone repos; open and update pull requests.',
          'Resizable, collapsible sidebars and a simple composer with @file, /skill, and image paste.',
        ],
      },
      {
        title: 'Customize',
        items: [
          'Skills (SKILL.md or GitHub import) and native MCP servers (stdio and SSE).',
          'Auto-Memory and Auto-Skill suggestions after each session.',
          'Automations on interval, daily, or cron schedules.',
          'Channels: Telegram, Discord, Slack, and webhooks.',
        ],
      },
      {
        title: 'Security',
        items: [
          'Daemon listens on 127.0.0.1 only.',
          'Local token required for every API, WebSocket, and terminal request.',
          'Strict CORS and Host header checks against DNS rebinding.',
        ],
      },
    ],
  },
];
