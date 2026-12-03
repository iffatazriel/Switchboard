<div align="center">

<img src="packages/web/public/favicon.svg" width="72" height="72" alt="Switchboard logo" />

# Switchboard

**Every coding agent. One obsidian workbench.**

Run Claude Code, Codex, Gemini CLI, Command Code, OpenCode, Ollama, and OpenRouter side by side,<br />
and hand off tasks between them without losing context.

[![npm](https://img.shields.io/npm/v/switchboard-dev?color=000&labelColor=111&style=flat-square)](https://www.npmjs.com/package/switchboard-dev)
[![node](https://img.shields.io/badge/node-%E2%89%A522.5-000?labelColor=111&style=flat-square)](https://nodejs.org)
[![license](https://img.shields.io/badge/license-MIT-000?labelColor=111&style=flat-square)](LICENSE)

[Website](https://useswitchboard.vercel.app) · [npm](https://www.npmjs.com/package/switchboard-dev) · [Changelog](CHANGELOG.md)

</div>

<br />

<img src="docs/demo.png" alt="Switchboard workspace: Claude Code plans, Command Code edits on a worktree, Codex runs tests" />

## Quickstart

No clone needed. Requires **Node.js 22.5+** (Node 24 recommended).

```bash
# Run inside any repository
npx switchboard-dev

# Or install globally
npm install -g switchboard-dev
switchboard
```

Switchboard starts a local daemon and opens `http://localhost:4310/app`.

| Option | Description |
| --- | --- |
| `--port 4310` | Use a custom port |
| `--cwd /path/to/repo` | Open a specific repository |
| `--no-open` | Start without opening the browser |

## Supported agents

| Type | Agents |
| --- | --- |
| **Local CLI** (auto-detected) | Claude Code, Codex, Gemini CLI, Command Code, OpenCode, or any custom CLI |
| **API** (live model list) | OpenRouter, Ollama, any OpenAI-compatible endpoint |

## Features

**Agents and handoff**
- **Handoff without losing context:** switch agents mid-session; history, Memory, Skills, MCP servers, and Git diffs carry over.
- **Model and effort picker:** models are fetched live, with reasoning effort `low` / `medium` / `high` / `max`.
- **Capabilities and approvals:** toggle file, shell, web, MCP, and vision access per agent; approve or reject risky actions inline.

**Workspace**
- **Git Worktree per session:** run parallel agents on isolated branches.
- **Real terminal:** `xterm.js` connected to a PTY in your workspace or worktree.
- **Changes panel:** diff, commit, push, and open pull requests on GitHub.
- **Composer:** `@file` mentions, `/skill` autocomplete, and image paste.

**Customize**
- **Skills:** write `SKILL.md` or import from any GitHub repo.
- **MCP servers:** native `stdio` and `SSE` client, so agents use real MCP tools.
- **Auto-Memory and Auto-Skill:** sessions suggest new Memory and Skills; review them or auto-save.
- **Automations:** run agents on an interval, daily, or cron schedule.
- **Channels:** Telegram, Discord, Slack, and webhooks for results and two-way chat.

## Security

Switchboard runs agents that can edit files and run shell commands, so the daemon is locked down by default:

- Listens on `127.0.0.1` only.
- Every API, WebSocket, and terminal request needs a local token, stored in `~/.switchboard/auth-token` (mode `0600`).
- Requests from other websites are rejected (strict CORS, Host header check against DNS rebinding).
- GitHub tokens are never written to `.git/config` and are excluded from backups.

Sessions, Skills, MCP configs, Memory, and settings are stored in SQLite under `~/.switchboard/`. Your code, CLI logins, and API keys stay on your machine.

## Local development

```bash
pnpm install
pnpm dev          # server on :4310, web on :5173
pnpm typecheck
pnpm build:pkg    # build the npm package
```

| Package | Stack |
| --- | --- |
| `packages/web` | React 19, Vite, TypeScript, Tailwind CSS v4, `xterm.js` |
| `packages/server` | Node.js, Hono, WebSocket, `node:sqlite`, MCP client, CLI/API adapters |

## License

[MIT](LICENSE)
