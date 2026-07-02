# PulseCore — Architecture

PulseCore is the **live graph-visualization layer** of Parth's layered AI
Operating System. This document describes the Phase 1 MVP as approved by the
Codex CLI architecture review (verdict: MODIFY → scoped-down read-only graph).

---

## 1. Layer diagram

```
              ┌─────────────────────────────────────────────┐
   review     │  Codex   — reviewer / planner / manager      │   role node
              └───────────────────────┬─────────────────────┘
              ┌───────────────────────┴─────────────────────┐
   operator   │  Claude Code — implementation operator       │   role node
              └──┬──────────┬──────────┬──────────┬──────────┘
                 │          │          │          │
   tools     ┌───▼───┐ ┌────▼───┐ ┌────▼────┐ ┌───▼─────┐
             │GitNexus│ │Obsidian│ │Local LLM│ │ OpenClaw│      runtime nodes
             └───┬────┘ └───┬────┘ └────┬────┘ └────┬────┘
                 │          │           │           │
   specialist ┌──▼─────┐    │           │           │
   / swarm    │Octogent│──▶ RuFlo       │           │
              └──┬─────┘    │           │           │
                 │          │           │           │
   bus        ┌──▼──────────▼───────────▼───────────▼──┐
              │  Task Queue — orchestration event bus    │       runtime node
              └───────────────────┬──────────────────────┘
   observ.    ┌───────────────────▼──────────────────────┐
              │  PulseOS — monitoring dashboard (:4317)    │       runtime node
              └──────────────────────────────────────────┘
```

Edges are either **structure** (the static layered command topology) or
**telemetry** (real event routes). Only telemetry edges — and only when their
source node emits a real event — animate.

---

## 2. Data flow

```
  external systems          PulseCore (Next.js server process)         browser
  ───────────────           ──────────────────────────────────         ───────
  GitNexus :4747   ─probe─▶  GitNexusAdapter  ┐
  OpenClaw :18789  ─WS────▶  OpenClawAdapter  │
  RuFlo files      ─read──▶  RufloAdapter     ├─▶ Event Bus ─▶ /api/stream ─SSE─▶ edges
  Octogent :8787   ─probe─▶  OctogentAdapter  │   (ring buffer  /api/graph  ─poll▶ nodes
  Ollama :11434    ─probe─▶  OllamaAdapter    │    + lastEvent
  Obsidian vault   ─scan──▶  ObsidianAdapter  │    per source)
  PulseOS :4317    ─probe─▶  PulseOsAdapter   ┘         │
                                                        └─▶ buildGraph() normalizes
                                                            every adapter into one
                                                            GraphResponse
```

- **`GET /api/graph`** — fixed topology + each node's normalized `NodeStatus`
  (state, detail, checks, links) + `lastEventAt`. Polled every 5 s.
- **`GET /api/stream`** — SSE of the real event bus; recent ring-buffer history
  is replayed on connect.
- The browser marks a node "hot" for 4 s after each real event from it; hot
  source nodes animate their outgoing edges. No event → no animation.

---

## 3. Roles in the layered AI OS

| Layer | Role in the AI OS | PulseCore Phase 1 representation |
|-------|-------------------|----------------------------------|
| **Codex** | Top-level reviewer / planner / manager — reviews plans, approves or blocks. | `role` node, `idle` — no live telemetry source yet. |
| **Claude Code** | Implementation operator — writes and edits code. | `role` node, `idle` — no live telemetry source yet. |
| **Local LLM** | Delegated small reviewed tasks (Ollama models). | `runtime` node — model listing only. **Delegation is Phase 2+.** |
| **Obsidian** | Long-term memory / reference layer. | `runtime` node — vault metadata only. **Content search is Phase 2+.** |
| **GitNexus** | Code graph / dependency / blast-radius layer. | `runtime` node — serve health + index freshness. |
| **Octogent** | Specialist agent layer (terminals / tentacles). | `runtime` node — reachability telemetry. Dormant until started. **Specialist-role overlay is Phase 2+.** |
| **RuFlo** | Parallel / swarm execution layer. | `runtime` node — file telemetry. **Swarm control is Phase 2+.** |
| **Hermes** (OpenClaw) | Channel / external IO layer. | `runtime` node — gateway connection / channels / sessions. |
| **PulseOS** | Monitoring dashboard. | `runtime` node — reachability + agent count. |

---

## 4. Per-system flow (Phase 1)

- **GitNexus flow** — `GitNexusAdapter` probes `GET :4747/api/health` and
  `/api/info`, and reads `<repo>/.gitnexus/meta.json` for symbol/relation counts
  and index freshness. State: healthy → `online`, hung → `degraded`, server down
  but index present → `idle`.
- **Obsidian memory flow** — `ObsidianAdapter` performs a bounded directory walk
  of the vault and reports **only** the markdown file count and newest modified
  timestamp. Note names, paths, and **contents are never read**.
- **Local LLM flow** — `OllamaAdapter` calls `GET :11434/api/tags` to list
  installed models. No prompts are sent; no `/api/chat` call is made.
- **OpenClaw flow** — `OpenClawAdapter` holds a persistent WebSocket JSON-RPC
  connection to the gateway as a loopback backend client with `operator.read`
  scope, polling `channels.status` / `agents.list` / `sessions.list` /
  `skills.status`. The shared token is read at runtime and never exposed.
- **Octogent / RuFlo flow** — `OctogentAdapter` probes `GET :8787` read-only
  endpoints; when unreachable the node is `dormant`. `RufloAdapter` reads
  `.claude-flow` / `.swarm` files; uninitialized RuFlo reports `dormant`,
  daemon-stopped reports `idle`. Neither is ever controlled.

---

## 5. Safety boundaries

PulseCore Phase 1 is strictly read-only and enforces:

1. Read-only — HTTP `GET`, file reads, and Hermes (OpenClaw) `operator.read` scope only.
2. No subprocess execution.
3. No `POST` / `PATCH` / `PUT` / `DELETE` to any observed system.
4. No Obsidian note contents sent to the browser.
5. No Octogent terminal scrollback / transcript content shown.
6. No secrets, tokens, or raw config sent to the browser or logged.
7. Offline / dormant / stub systems are labeled explicitly.
8. Animated edges are backed only by real events (source + timestamp + kind).
9. PulseOS remains untouched and independently runnable on `:4317`.

---

## 6. Limitations

- Codex and Claude have no live telemetry feed — they are static role nodes.
- Octogent is dormant (never installed/started); its node will stay `dormant`
  until `pnpm install` + native build + start.
- RuFlo has no runtime API; telemetry depends on its on-disk files existing.
- The Workflow/command edges (`structure`) never animate — there is no
  command-flow telemetry in Phase 1, and inventing it would be fake.
- GitNexus / Hermes (OpenClaw) adapters are copy-adapted from PulseOS (Codex-approved
  Phase 1 duplication); a shared package is deferred to Phase 2.

---

## 7. Next steps (Phase 2+)

1. Local LLM delegation wrapper — `delegate(task)` with retries, prompt
   logging, redaction, timeout, and a Claude/Codex review workflow.
2. Obsidian context adapter — targeted note search + summarization (read-only).
3. Octogent specialist-role overlay mapped onto tentacles + child terminals,
   plus the `terminal-events` WebSocket feed.
4. GitNexus impact / blast-radius surfaced in the graph.
5. RuFlo runtime/event integration once its daemon is active.
6. Extract the shared adapter primitives into a local package used by both
   PulseCore and PulseOS.
