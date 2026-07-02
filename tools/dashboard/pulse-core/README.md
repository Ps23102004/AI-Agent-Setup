# PulseCore

A **live orchestration graph** for the AI Operating System (`AI-Agent-Setup`) —
a KZZY-Pulse-style animated node/edge graph of the layered AI stack.

> **Phase 1 MVP — read-only by design.** PulseCore *observes* the stack and
> renders it. It runs no agents, sends no commands, executes no subprocesses,
> and never mutates any system. This scope was defined by a Codex CLI
> architecture review (verdict: MODIFY → scoped-down Phase 1). PulseOS — the
> separate monitoring dashboard on port `4317` — is untouched.

---

## What PulseCore is

A graph dashboard where each node is a system in the layered AI OS and each
edge is a route between them. Node status comes from read-only adapters; edges
**animate only when a real event flows** — there is no synthetic telemetry.

| Node | Layer | Phase 1 data source |
|------|-------|---------------------|
| **Codex** | review | role node — no live telemetry |
| **Claude Code** | operator | role node — no live telemetry |
| **GitNexus** | tool | HTTP probe `:4747` + `.gitnexus/meta.json` |
| **Obsidian** | tool | vault metadata scan (counts only — no contents) |
| **Local LLM** | tool | Ollama `GET /api/tags` model listing |
| **Hermes** (OpenClaw) | tool | WebSocket JSON-RPC, `operator.read` scope |
| **Octogent** | specialist | HTTP probe `:8787` (dormant until started) |
| **RuFlo** | swarm | read-only `.claude-flow` / `.swarm` file telemetry |
| **Task Queue** | bus | the in-process orchestration event bus |
| **PulseOS** | observability | HTTP probe `:4317` |

Node states: **online** · **degraded** · **offline** · **dormant** (built but
not running) · **idle** (no live telemetry) · **unknown**. Offline / dormant
systems are always labeled explicitly.

---

## How to run it

Requires **Node 18.18+** (built on Node 26) and npm.

```bash
cd tools/dashboard/pulse-core
npm install
npm run dev      # http://localhost:4318
```

```bash
npm run build    # production build
npm run start    # serve the build on :4318
```

PulseCore (`:4318`) and PulseOS (`:4317`) run independently — neither depends
on the other being up.

---

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full layer diagram and data
flow. In short:

```
Adapters (read-only) ──▶ Event Bus ──▶ /api/stream (SSE)  ──▶ edge animation
        │                              /api/graph (poll)  ──▶ node status
        └─ GitNexus · Hermes · RuFlo · Octogent · Ollama · Obsidian · PulseOS
```

- **`GET /api/graph`** — the fixed topology with each node's live normalized status.
- **`GET /api/stream`** — SSE feed of the real orchestration event bus.
- Adapters run as singletons inside the Next.js process, started lazily on the
  first request. Stack: **Next.js 15 · React 19 · TypeScript · Tailwind ·
  @xyflow/react**.

---

## What is real vs. stubbed (Phase 1)

- **Real:** GitNexus serve health + index freshness; Hermes (OpenClaw) gateway
  connection / channels / sessions; RuFlo file telemetry; Octogent reachability;
  Ollama model listing; Obsidian note counts; PulseOS reachability; the event
  bus and edge animation.
- **Honest stub / dormant:** Octogent shows `dormant` (its API is not running);
  RuFlo shows `idle`/`dormant` when its daemon is stopped or uninitialized.
- **Role nodes:** Codex and Claude have no live telemetry source in Phase 1 and
  are shown as `idle` role nodes — not as active agents.

## Deferred to Phase 2+ (per the Codex review)

Local LLM delegation (`delegate(task)` / Ollama `/api/chat`), Obsidian content
search & summarization, Octogent specialist-role overlay, GitNexus impact
analysis from the UI, any control/execution action, task-queue mutation, and
extraction of a shared adapter package.

---

## Safety boundaries (enforced)

PulseCore is **read-only**: HTTP `GET` only, file reads only, Hermes (OpenClaw)
`operator.read` scope only — no `POST`/`PATCH`/`PUT`/`DELETE` to any system, no
subprocess execution, no agent runs. Obsidian note **contents are never read**
(metadata only). Secrets/tokens are read at runtime server-side and never sent
to the browser or logged. Every animated edge is backed by a real event.

---

*Built by Claude Code under a Codex-reviewed Phase 1 plan. PulseOS and the
vendored tools in `tools/orchestration/` are observed read-only and untouched.*
