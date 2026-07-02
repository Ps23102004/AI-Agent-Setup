# PulseOS

A **real orchestration dashboard** for the AI Operating System (`AI-Agent-Setup`).
PulseOS gives one glanceable surface for *what the whole agent stack is doing
right now* — live GitNexus / RuFlo / Hermes (OpenClaw) integration, a real orchestration
event bus, agent status with CLI/service checks, recent Obsidian notes, and host
health.

> **Read-only by design.** PulseOS only *observes* — it never deletes, never
> handles destructive actions, and never runs an agent. CLI checks are pure PATH
> lookups; the Obsidian panel reads file metadata only; the Hermes (OpenClaw) connection
> uses `operator.read` scope only. Where a real API or credential is missing,
> PulseOS shows an honest **placeholder / stub** state — it never fakes a working
> integration or invents activity.

---

## What PulseOS is

PulseOS is the **observability / orchestration-monitor layer** of Parth's AI
workflow. It does not run agents — it watches the real systems and presents
their live state.

### Panels

| Panel               | What it shows                                                            | Data source                              |
| ------------------- | ------------------------------------------------------------------------ | ----------------------------------------- |
| **Agents & Tools**  | Status cards for Claude, Codex, Gemini, GLM, Grok, Local LLM, GitNexus, Obsidian, Hermes (OpenClaw), RuFlo — each with live CLI / HTTP / WebSocket / filesystem checks | `/api/status` |
| **Orchestration Stream** | Real event feed from GitNexus, RuFlo, and Hermes (OpenClaw)         | `/api/stream` (SSE — real event bus)       |
| **Workflow Pipeline** | The AI Council routing stages — static reference                      | `pulseos.config.json`                      |
| **System Health**   | Host platform, CPU, load, memory, uptime, agent state counts             | `/api/status` (real `os` metrics)          |
| **Recent Obsidian Notes** | Latest-modified markdown files in the vault                        | `/api/notes` (live, metadata only)         |
| **Local Services**  | Quick links to Hermes (OpenClaw), Ollama, AI Maestro, Octogent, GitNexus | `pulseos.config.json`                      |

---

## Orchestration core

PulseOS runs a small **server-side orchestration core** inside the Next.js Node
process. Three collectors feed an in-process **event bus**; the API routes read
their snapshots and stream their events.

```
   Hermes gateway       ┌──────────── Next.js Node process ────────────┐
   ws://…:18789  ◀────▶ │  OpenClawClient ─┐                           │
                        │  (persistent WS) │                           │
   GitNexus :4747  ◀────│  GitNexusCollector ├──▶ EventBus ──▶ /api/stream (SSE)
   .gitnexus/meta.json  │  (HTTP + files)  │         │                 │
                        │                  │         └──▶ /api/status   │
   RuFlo files     ◀────│  RufloAdapter ───┘              (snapshots)   │
   .claude-flow/.swarm  └───────────────────────────────────────────────┘
```

- **GitNexus** — probes the `gitnexus serve` HTTP server (`:4747/api/health`,
  distinguishing **healthy / hung / down**) and reads `.gitnexus/meta.json` for
  repo index freshness (symbol counts, `lastCommit` vs current `HEAD`).
- **RuFlo** — a safe file adapter. RuFlo exposes no runtime API, so PulseOS
  watches its on-disk telemetry (`.claude-flow/daemon-state.json`, `daemon.log`,
  `.swarm/{agents,tasks}/*.json`) and streams `daemon.log` lines as events. When
  RuFlo is not initialized it reports that honestly.
- **Hermes** (OpenClaw) — a persistent WebSocket JSON-RPC client. The gateway has no REST
  API; PulseOS connects as a loopback backend client with `operator.read` scope,
  polls read-only RPCs (`channels.status`, `agents.list`, `sessions.list`,
  `skills.status`), and forwards real gateway events to the bus. The shared token
  is read at runtime from `~/.openclaw/openclaw.json` and **never logged or sent
  to the browser**. Reconnects with backoff.

The collectors start lazily on the first `/api/status` or `/api/stream` request
(`bootstrapCollectors()`), as singletons that survive dev HMR.

---

## How to run it

Requirements: **Node 18.18+** (built and tested on Node 26) and npm.

```bash
cd tools/dashboard/pulseos

npm install        # install dependencies (skip if node_modules is present)
npm run dev        # start the dev server
```

Then open **http://localhost:4317**.

```bash
npm run build      # production build
npm run start      # serve the production build on :4317
```

---

## What is live vs. stubbed

| Agent / panel            | State in the monitor                                                       |
| ------------------------ | -------------------------------------------------------------------------- |
| **GitNexus**             | **Live** — `gitnexus serve` health probe + `.gitnexus` index freshness      |
| **Hermes** (OpenClaw)     | **Live** — persistent WebSocket JSON-RPC: connection, channels, sessions, skills |
| **RuFlo**                | **Live detection** — folder / daemon / agents / tasks from on-disk telemetry; reports "not initialized" honestly |
| **Orchestration Stream** | **Live** — real events from the three collectors; no synthetic feed         |
| **CLI checks** — claude, codex, gitnexus, ollama, openclaw | **Live** — read-only PATH lookup     |
| **Local LLM (Ollama)**   | **Live** — CLI check + HTTP probe of `:11434/api/tags`                      |
| **Obsidian**             | **Live** — vault directory check + recent-notes scan (metadata only)        |
| **System Health**        | **Live** — real `os` metrics (CPU, load, memory, uptime)                    |
| **Claude / Codex**       | CLI checked live; the **provider API itself is a placeholder**              |
| **OpenAI / Gemini / Grok** | **Env-check** — card shows **Configured** when the provider API-key env var is set in the environment; no live model API call is wired |
| **Workflow Pipeline**    | **Static reference** — pipeline definition only; live run tracking not yet wired |

Agent card states: **online** (green) · **degraded** (amber) · **offline** (red)
· **stub** (grey — placeholder / no live endpoint).

---

## Phases 15–27 — operator CLIs (v0.5.0)

Phases 15–27 add **real** capabilities, but the dashboard stays a commandless,
read-only observatory. Every real call or action runs only through an
operator-invoked `pulse-*` CLI; the dashboard only *displays* the append-only
records they write to git-ignored `.pulseos/`. They were built under the Codex
review gates `docs/ai-os/pulseos/codex-review-phases-15-23.md` and
`codex-review-phases-24-27.md`.

| CLI | What it does | Posture |
| --- | ------------ | ------- |
| `npm run model` | Real bounded local Ollama model invocation | Advisory records only |
| `npm run council-run` | The AI Council runtime executor + feedback loop | In-progress runs; feedback is advisory evidence |
| `npm run phone` | Outbound phone-notification dispatch | Dry-run by construction |
| `npm run grant` | Hash-chained approval grants | Records authority; executes nothing |
| `npm run control` | The controlled-action allowlist runner | Allowlist-only, gated, audited, kill switch |
| `npm run browser-plan` | Browser-action planning | Planning only; no browser opened |
| `npm run memory` | nomic-embedding memory retrieval (incl. feedback) | Repo-local, cited, no vault dump |
| `npm run demo` | The supervised 12-step end-to-end demo | Local-only, non-destructive, no push |
| `npm run web` | The bounded live web-provider call (Phase 25) | Mock by default; `--live` makes ONE OpenAI request |
| `npm run phone-live` | The gated real outbound phone notification (Phase 26) | Dry-run unless all 9 readiness gates pass |

`council-run feedback` / `feedback-list` / `feedback-search` (Phase 24) capture
and read the hardened `LocalModelFeedback` log. Per-phase detail:
`docs/ai-os/pulseos/31`–`43`.

---

## Configuration — `pulseos.config.json`

- **`orchestration.gitnexus`** — `serveUrl`, probe timeout, poll interval.
- **`orchestration.ruflo`** — `claudeFlowDir` / `swarmDir` (resolved relative to
  the PulseOS app directory), poll interval.
- **`orchestration.openclaw`** — `wsUrl`, `configFile` (where the gateway token
  is read from at runtime), refresh interval, reconnect backoff bounds.
- **`obsidian.vaultPath`** — vault scanned for recent notes (metadata only).
- **`dashboard`** — port, poll interval, real-time transport.
- **`providers`** — Claude / Codex / OpenAI / Gemini / Grok + the local Ollama
  model registry: roles, `apiKeyEnv` names, and `councilRail` mapping.
  **No secrets are stored in this file.**

---

## Real-time architecture

- **Polling** — `hooks/use-poll.ts` polls `GET /api/status` every
  `dashboard.pollIntervalMs` ms.
- **SSE** — `GET /api/stream` streams the real orchestration event bus; a new
  client is replayed the recent ring-buffer history first.
- **WebSocket** — used internally by the Hermes (OpenClaw) collector (the gateway control
  plane). `dashboard.realtime.websocketUrl` remains a placeholder for a future
  PulseOS-owned browser WS transport.

---

## Project layout

```
pulseos/
├── pulseos.config.json     # single source of wiring/config
├── app/
│   ├── page.tsx            # dashboard home
│   ├── globals.css
│   └── api/
│       ├── status/route.ts # polling endpoint — CLI/fs checks + collector snapshots
│       ├── stream/route.ts # SSE — the real orchestration event bus
│       └── notes/route.ts  # recent Obsidian notes (metadata only)
├── components/             # header, dashboard, agent cards, panels (UI)
├── hooks/use-poll.ts       # polling hook
└── lib/
    ├── agents.ts           # static agent registry
    ├── cli.ts              # read-only PATH lookup
    ├── config.ts / types.ts / utils.ts / health.ts / notes.ts
    └── server/             # server-only orchestration core
        ├── event-bus.ts    # in-process pub/sub + ring buffer
        ├── gitnexus.ts     # gitnexus serve probe + index reader
        ├── ruflo.ts        # read-only RuFlo file adapter + watchers
        ├── openclaw.ts     # persistent OpenClaw WebSocket JSON-RPC client
        ├── collector.ts    # bootstrap + wiring
        ├── paths.ts        # path helpers
        └── types.ts        # collector snapshot types
```

Stack: **Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS**. No
new npm dependencies for the orchestration core — Node 26's global `WebSocket`,
`fs`, and `fetch` cover it.

---

## Future integrations

1. **Live workflow runs** — drive the Workflow Pipeline from a real run log
   instead of showing it as a static reference.
2. **RuFlo activity depth** — per-agent / per-task detail once RuFlo is
   initialized and producing telemetry.
3. **GitNexus graph queries** — surface impact-analysis summaries via the
   `:4747` graph API.
4. **Provider reachability** — credential/ping checks for Claude, Codex, Gemini,
   Grok (env-var presence + a cheap request), still no secrets in config.
5. **Browser WebSocket transport** — a PulseOS-owned WS for sub-second updates.
6. **Cost & usage panel** — token/cost tracking per provider.

---

*Built by Claude Code. Existing tools in `tools/dashboard/` and
`tools/orchestration/` are observed read-only and were left untouched.*
