# Changelog

All notable changes to Switchboard. Also shown at [useswitchboard.vercel.app/changelog](https://useswitchboard.vercel.app/changelog).

## 0.1.3 — 2026-12-04

Real terminal and interactive agents.

### Added
- Real terminal on every OS: native PTY via `node-pty` (ConPTY on Windows), with colors, arrow keys, history, autocomplete, and resize.
- Run Claude Code, Codex, Gemini CLI, Command Code, or OpenCode interactively inside the Workbench terminal, in the session's worktree.
- Multiple terminal tabs per session. Terminals keep running when you switch tabs, sessions, or reload the page.

### Changed
- Windows terminal defaults to PowerShell (or the shell set in Settings).

## 0.1.2 — 2026-12-04

### Fixed
- Windows: the daemon no longer crashes when it cannot open the browser (`spawn cmd ENOENT`); it prints the URL instead.
- Windows: agent detection uses the full path to `where.exe`.

## 0.1.1 — 2026-12-04

Windows fixes.

### Fixed
- `npx switchboard-dev` crashed on Windows with `ERR_UNSUPPORTED_ESM_URL_SCHEME`.
- CLI agents and MCP servers installed as `.cmd` shims (Claude Code, Codex, `npx`, and others) now start on Windows.
- Terminal opens on Windows using `cmd.exe` (or the shell set in Settings) instead of crashing the daemon.

## 0.1.0 — 2026-12-03

First public release. Install with `npx switchboard-dev`, no clone needed.

### Agents
- Local CLI agents: Claude Code, Codex, Gemini CLI, Command Code, OpenCode, plus any custom CLI.
- API agents: OpenRouter, Ollama, and OpenAI-compatible endpoints with live model lists.
- Hand off a session to another agent with history, Memory, Skills, MCP, and diffs.
- Reasoning effort (low / medium / high / max), per-agent capabilities, and inline approvals.

### Workspace
- Git Worktree per session, real PTY terminal, and a Changes panel with commit and push.
- GitHub: connect with gh CLI, token, or browser login; clone repos; open and update pull requests.
- Resizable, collapsible sidebars and a simple composer with @file, /skill, and image paste.

### Customize
- Skills (SKILL.md or GitHub import) and native MCP servers (stdio and SSE).
- Auto-Memory and Auto-Skill suggestions after each session.
- Automations on interval, daily, or cron schedules.
- Channels: Telegram, Discord, Slack, and webhooks.

### Security
- Daemon listens on 127.0.0.1 only.
- Local token required for every API, WebSocket, and terminal request.
- Strict CORS and Host header checks against DNS rebinding.
