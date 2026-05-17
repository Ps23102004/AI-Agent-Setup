# PulseOS

A **workflow monitor** for the AI Operating System (`AI-Agent-Setup`). PulseOS
gives one glanceable surface for *what the whole agent stack is doing right
now* — agent status with real CLI/service checks, recent Obsidian notes, a live
task stream, the workflow timeline, and host health.

> **Read-only by design.** PulseOS only *observes* — it never deletes, never
> handles secrets, and never runs an agent. CLI checks are pure PATH lookups
> (the binary is never executed); the Obsidian panel reads file metadata only,
> never note contents. Where a real API or credential is missing, PulseOS shows
> an honest **placeholder / stub** state — it never fakes a working integration.

---

## What PulseOS is

PulseOS is the **dashboard / monitoring layer** in Parth's AI workflow:

```
Obsidian (memory)
   ↑↓
.claude/ (project rules)
   ↑↓
AI Council (thinking / review)
   ↑↓
Claude Operator ─ RuFlo Swarm ─ Octogent UI
   ↑↓
GitNexus (repo graph)   OpenClaw (gateway)
   ↑↓
PulseOS  ← you are here   (health + activity workflow monitor)
```

It does **not** run agents or execute work. It *observes* the stack and
presents it — mission-control glass, not the engine.

### Panels

| Panel               | What it shows                                                            | Data source                              |
| ------------------- | ------------------------------------------------------------------------ | ----------------------------------------- |
| **Agents & Tools**  | Status cards for Claude, Codex, Gemini, Grok, Local LLM, GitNexus, Obsidian, OpenClaw, RuFlo — each with its own CLI / HTTP / filesystem checks | `/api/status` (live)         |
| **Task Stream**     | Rolling feed of task events                                              | `/api/stream` (SSE — **demo feed**)        |
| **Workflow Timeline** | The AI Council pipeline (Classify → Plan → Research → Execute → Review → Log) | `pulseos.config.json` (**demo run state**) |
| **System Health**   | Host platform, CPU, load, memory, uptime, agent online/degraded/offline/stub counts | `/api/status` (real `os` metrics)  |
| **Recent Obsidian Notes** | Latest-modified markdown files in the vault, with copy-path and open-in-Obsidian | `/api/notes` (live, metadata only)   |
| **Local Services**  | Quick links to OpenClaw, Ollama, AI Maestro, Octogent, GitNexus          | `pulseos.config.json`                      |

---

## How to run it

Requirements: **Node 18.18+** (built and tested on Node 26) and npm.

```bash
cd tools/dashboard/pulseos

npm install        # install dependencies (skip if node_modules is present)
npm run dev        # start the dev server
```

Then open **http://localhost:4317**.

Other scripts:

```bash
npm run build      # production build
npm run start      # serve the production build on :4317
```

The port and poll interval live in `pulseos.config.json` → `dashboard`.

---

## What is live vs. stubbed

| Agent / panel            | State in the monitor                                                       |
| ------------------------ | -------------------------------------------------------------------------- |
| **CLI checks** — claude, codex, gitnexus, ollama, openclaw | **Live** — read-only PATH lookup; resolved path shown |
| **Local LLM (Ollama)**   | **Live** — CLI check + HTTP probe of `:11434/api/tags`                      |
| **OpenClaw**             | **Live** — CLI check + HTTP probe of `:18789`                               |
| **GitNexus**             | **Live** — CLI check + optional `:4747` graph-server probe (hints if offline) |
| **Obsidian**             | **Live** — vault directory check + recent-notes scan (metadata only)        |
| **RuFlo**                | **Live detection** — folder / `package.json` / `node_modules`; `stub` state because it has no runtime HTTP endpoint |
| **Claude / Codex**       | CLI is checked live; the **provider API itself is a placeholder** (no call wired) |
| **Gemini / Grok**        | **Stub** — provider placeholders, no CLI and no API wired                   |
| **System Health**        | **Live** — real `os` metrics (CPU, load, memory, uptime)                    |
| **Task Stream**          | **Demo SSE feed** — clearly labelled; not a real task queue                 |
| **Workflow Timeline**    | **Demo run state** — sample stage progress, not a real run log              |

Agent card states: **online** (green) · **degraded** (amber — installed but a
service is down) · **offline** (red — expected but missing) · **stub** (grey —
placeholder / no live endpoint). Failed checks show a command hint inline.

---

## Configuration — `pulseos.config.json`

All wiring lives in one file at the project root. Key sections:

- **`helix.workflowMode`** — `standard` | `isolated` | `review-only`.
- **`dashboard`** — port, poll interval, real-time transport config.
- **`ports`** — known local service ports (PulseOS, OpenClaw, Ollama, GitNexus, AI Maestro, Octogent).
- **`services`** — per-service URLs and `healthCheck` endpoints. `healthCheck: null`
  means PulseOS will not probe it. `services.ruflo.path` is resolved relative to
  the PulseOS app directory.
- **`obsidian.vaultPath`** — the Obsidian vault to scan for recent notes
  (`recentNotesLimit` caps how many are shown). Read-only — only file names,
  relative paths, and modified times are read; **note contents are never opened**.
- **`providers`** — Claude / Codex / Gemini / Grok / Local LLM metadata, including
  which env var holds each API key (`apiKeyEnv`). **No keys are stored here** —
  they would be read from the environment at runtime when integrations land.
- **`workflow.pipeline`** — the council routing stages drawn in the timeline.

---

## Real-time architecture

PulseOS is built **real-time-ready** with a swappable transport:

- **Polling** *(active default)* — `hooks/use-poll.ts` polls `GET /api/status`
  every `dashboard.pollIntervalMs` ms.
- **SSE** *(active for the task stream)* — `GET /api/stream` pushes events over
  Server-Sent Events; `components/task-stream.tsx` consumes them.
- **WebSocket** *(stub)* — `dashboard.realtime.websocketUrl` is a placeholder for
  a future dedicated WS server. Consumers depend only on the `StatusResponse` /
  `TaskEvent` shapes in `lib/types.ts`, so the transport can be swapped without
  touching the UI.

---

## Project layout

```
pulseos/
├── pulseos.config.json     # single source of wiring/config
├── app/
│   ├── layout.tsx          # root layout
│   ├── page.tsx            # dashboard home (loads config server-side)
│   ├── globals.css         # Tailwind + theme
│   └── api/
│       ├── status/route.ts # polling endpoint — CLI/HTTP/fs checks + os metrics
│       ├── stream/route.ts # SSE task feed (demo)
│       └── notes/route.ts  # recent Obsidian notes (metadata only)
├── components/
│   ├── ui/                 # Card / Badge primitives (shadcn-style)
│   ├── header.tsx
│   ├── dashboard.tsx       # client orchestrator (owns polling)
│   ├── agent-card.tsx      # agent card + per-check rows
│   ├── agent-grid.tsx
│   ├── task-stream.tsx
│   ├── workflow-timeline.tsx
│   ├── system-health.tsx
│   ├── recent-notes.tsx    # Obsidian notes panel
│   └── service-links.tsx
├── hooks/
│   └── use-poll.ts         # polling hook (transport-swappable)
└── lib/
    ├── agents.ts           # static agent registry (CLI / probe / fs targets)
    ├── cli.ts              # read-only PATH lookup (binaries never executed)
    ├── config.ts           # config loader
    ├── health.ts           # safe HTTP probe
    ├── notes.ts            # read-only vault scan (metadata only)
    ├── types.ts            # shared types
    └── utils.ts            # cn() + formatters
```

Stack: **Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS**.
UI primitives are shadcn-style (`Card`, `Badge`) written directly into
`components/ui/` — no `shadcn` CLI dependency, so the project installs cleanly.

---

## How it fits Parth's AI workflow

PulseOS is the **observability layer** described as *Pulse* in
`.claude/CLAUDE.md`. It sits below the orchestration tools as the human-facing
glass:

- **Operators** (Claude) and **reviewers** (Codex) keep working in their own
  tools; PulseOS just reflects their CLI availability and state.
- The **Workflow Timeline** mirrors the AI Council routing
  (`ChatGPT → Codex → Gemini → Grok → Claude → Codex review → Obsidian log`).
- **OpenClaw**, **Ollama**, and **GitNexus** are probed live; their CLIs are
  detected on PATH.
- **Obsidian** is surfaced as both an agent card and a recent-notes panel.
- **RuFlo** is detected on disk (folder / deps) but shown as `stub` — it is a
  CLI swarm with no runtime endpoint to monitor yet.
- It is purely **read-only / observational** — consistent with the safety rules
  (no destructive actions, no Helix code modification, no secret handling, no
  auto-running of agents).

---

## Future integrations

Planned, in rough priority order:

1. **Real task stream** — replace the demo SSE feed with events from the RuFlo
   swarm and the orchestration log under `tools/orchestration/`.
2. **Live workflow runs** — drive the timeline from a real run log instead of
   the demo stage state.
3. **Provider reachability** — lightweight credential/ping checks for Claude,
   Codex, Gemini, Grok (env-var presence + a cheap request), still no secrets in config.
4. **GitNexus graph bridge** — surface impact-analysis summaries and index
   freshness once a `:4747` graph server is available.
5. **RuFlo runtime** — a status endpoint for the swarm so it can move from
   `stub` to live monitoring.
6. **WebSocket transport** — promote `dashboard.realtime.websocketUrl` from
   placeholder to a real server for sub-second updates.
7. **Cost & usage panel** — token/cost tracking per provider.

---

*Built by Claude Code. Existing tools in `tools/dashboard/` and
`tools/orchestration/` were left untouched.*
