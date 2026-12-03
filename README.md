# Switchboard

**Every coding agent. One obsidian workbench.**

Switchboard is a local-first, agent-agnostic developer workspace that lets you run local CLI/ACP coding agents and OpenAI-compatible API agents side by side — with seamless context handoff, GitHub-native Skills, live MCP tool execution, Git Worktree isolation, and a real interactive PTY terminal.

## Supported Agents

- **Local CLI & ACP (auto-detected):** Claude Code, Command Code (`cmd --headless`), Codex, Gemini CLI, OpenCode, or any custom CLI command.
- **API Providers (live model discovery):** OpenRouter, Ollama, OpenAI-compatible endpoints (`/v1/models` & `/api/tags`).

## Key Features

- **Zero-Loss Agent Handoff:** Switch agents mid-session while carrying full conversation history, workspace Memory, active Skills, MCP servers, and Git diffs.
- **Live Model Discovery & Reasoning Effort:** Auto-fetch models from `/v1/models` or Ollama `/api/tags`, and tune reasoning effort (`low` / `medium` / `high` / `max`) directly in the composer.
- **GitHub Skills & Native MCP Runtime:** Paste any GitHub repo link to import `SKILL.md` or MCP servers. Built-in JSON-RPC 2.0 client (`stdio` & `SSE`) discovers and executes real MCP tools natively.
- **Per-Agent Capabilities & Interactive Approvals:** Toggle Read Files, Edit Files, Run Shell, Web Fetch, MCP Tools, and Vision per agent. Pause sensitive writes or shell commands with inline **Approve / Reject** cards.
- **Git Worktree per Session:** Isolate parallel agent sessions onto dedicated Git worktree branches in one click.
- **Interactive PTY Terminal:** Embedded `xterm.js` terminal wired to a real POSIX PTY (`/ws/pty`) scoped to your workspace or active worktree.
- **`@file` Mentions, `/skill` Autocomplete & Image Paste:** Attach screenshots or reference files directly from the composer.

## Quickstart

Requires **Node.js 24+** and **pnpm**.

```bash
git clone https://github.com/iffatazriel/switchboard
cd switchboard
pnpm install
pnpm dev
```

- **Landing Page:** `http://localhost:5173/`
- **Workspace App:** `http://localhost:5173/app`
- **Local Daemon API:** `http://127.0.0.1:4310`

All sessions, Skills, MCP configs, Memory, and settings are stored locally in SQLite (`.data/agent-hub.sqlite`). Your source code, CLI auth, and API keys stay on your machine.

## Architecture

- `packages/web` — React 19, Vite, TypeScript, Tailwind CSS v4, `xterm.js`
- `packages/server` — Node.js, Hono, WebSocket (`/ws` & `/ws/pty`), SQLite (`node:sqlite`), Native MCP JSON-RPC 2.0 client, CLI/ACP/API adapters
