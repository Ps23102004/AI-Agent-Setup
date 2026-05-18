# Parth PulseOS — Architecture

PulseOS is the **orchestration layer** of Parth's AI OS: a live, neural-style
canvas where every agent, tool, project, and task is a node, and work flows
visibly between them. Inspired by 47 Industries' *Pulse*
(<https://47industries.com/projects/pulse>) — **not a clone**. It reuses
Pulse's good structural ideas and drops everything that does not fit a
single-operator, safety-gated AI OS.

- **Status:** design. Two runtime surfaces already exist (`tools/dashboard/
  pulseos`, `tools/dashboard/pulse-core`) — this design *unifies and extends*
  them; it does not start a third dashboard.
- **Companion docs:** `02-pulse-hub.md`, `03-neuralos-dashboard.md`,
  `04-agent-rails.md`, `05-strand-templates.md`, `06-event-schema.md`,
  `07-phone-reporting.md`, `08-tool-audit.md`, `09-phase-1-observer.md`,
  `28-phase-14-ai-council-runtime.md`, `30-provider-rails.md`,
  `codex-review.md`.
- **Provider rails:** the AI Council's local Ollama models and env-driven web
  providers are registered in `30-provider-rails.md` (audited 2026-05-18). The
  registry is descriptive metadata only — PulseOS calls no model (see §5).
- **Reviewed:** real Codex CLI architecture review — verdict **MODIFY**; the 5
  required changes are applied throughout these docs (`codex-review.md`).
- **Governs nothing executable.** PulseOS observes and visualizes. It does not
  execute actions — the action layer stays behind the Phase 6 human gate
  (`../phase-6-action-layer-design.md`).

---

## 1. 47 Pulse concepts — mapped to Parth PulseOS

| 47 Pulse concept | What it is there | Parth PulseOS equivalent | Verdict |
|------------------|------------------|--------------------------|---------|
| **Pulse Hub** | Central coordinator, single source of truth | **PulseOS Hub** — owns tasks, agent registry, shared state, session history, telemetry, Obsidian links, project graph, approvals | KEEP |
| **NeuralOS** workspace overlay | Canvas overlay on the host OS | **PulseOS Canvas** — a *dashboard* (browser), not an OS overlay; live node graph | KEEP (descoped) |
| **Agent Rail** | Distributed runtime; each operator owns scoped tools/repos | **PulseOS Rails** — 9 named lanes (Codex, Claude, GitNexus, Research, Local LLM, Memory, Phone, Dashboard, Validation) | KEEP |
| **Strand Templates** | Reusable institutional workflows, one-click pipelines | **PulseOS Strands** — reusable workflow templates; *one-click* stays Phase 6-gated | KEEP (gated) |
| **Shared state** | "What one agent learned, every agent knows" | Hub shared-state store + **Obsidian as the durable world model** | KEEP |
| **Live node graph** | Agents/builds/projects as draggable nodes | PulseCore graph — **already exists** | KEEP (built) |
| **Agent handoffs** | Work passed between agents | `agent.handoff` events on the bus | KEEP |
| **Live feed** | Real-time event stream by channel | Event feed — PulseOS Orchestration Stream **already exists** | KEEP (built) |
| **Terminal / session panels** | Pop-out PTYs, full filesystem access | **Read-only session panels** — transcript view only; live PTY is Phase 6-gated | KEEP (descoped) |
| **Reusable workflows** | — | Strands (see above) | KEEP |
| **Build / client / project nodes** | Work units as nodes | **Project nodes** — Helix, AI OS, Air Quality, Devtanya, university | KEEP |
| **Agent cast** (KRONOS/LEON/ATLAS/NOVA) | Four personified mascot agents | Real tools on rails — **no personification, no mascots** | REJECT (cosmetic) |
| **Cortex** semantic memory | Vector memory | Obsidian + `obsidian-mind` RAG — already present | KEEP (renamed) |
| **Cron scheduler** | Scheduled autonomous runs | — | KEEP LATER (autonomous → Phase 6+) |
| Instagram DM/comment automation, market monitoring, CRM-lite | Growth-agency features | — | REJECT (not Parth's workflow) |
| Cross-machine federation, cryptographic signing | Multi-machine company hub | — | KEEP LATER (single operator now) |

**Filter rule applied:** keep the orchestration *structure* (hub, rails,
strands, graph, feed, shared state); reject the agency/growth product features
and the mascot framing; defer multi-machine and scheduling behind their gates.

---

## 2. The PulseOS layer

```
                    ┌───────────────────────────────┐
   ONE TASK  ───────▶          PulseOS Hub           │  state + registry +
                    │  tasks · agents · shared state │  telemetry + approvals
                    │  sessions · telemetry · graph  │
                    └───────────────┬───────────────┘
                                    │  event bus (append-only feed)
   ┌────────────────────────────────┼────────────────────────────────┐
   │   RAILS (scoped lanes — work moves along a rail, never freelances)│
   ├──────────┬──────────┬──────────┬──────────┬──────────┬───────────┤
   │  Codex   │  Claude  │ GitNexus │ Research │ Local LLM│  Memory   │
   │  plan +  │ execute  │  graph + │ CGP/Gem/ │ Qwen/DS/ │ Obsidian  │
   │  review  │ operator │  blast   │  Grok    │  Gemma   │  log+index│
   ├──────────┴──────────┴──────────┼──────────┴──────────┴───────────┤
   │      Phone (OpenClaw/iMessage) │   Dashboard   │   Validation    │
   │      report + approve-by-text  │  visualize    │  tests/Docker/CI│
   └────────────────────────────────┴───────────────┴─────────────────┘
                                    │
                    ┌───────────────▼───────────────┐
                    │   PulseOS Canvas (the UI)      │
                    │  node graph · live feed ·      │
                    │  read-only session panels      │
                    └────────────────────────────────┘
```

- **One task in.** The operator gives a single task. It becomes a Hub task
  node at the center of the canvas.
- **Rails carry the work.** Each step runs on a named rail with a fixed scope.
  A rail cannot do another rail's job — Claude executes, Codex reviews,
  GitNexus maps; none of them swap roles.
- **The Hub is the source of truth.** Every rail reads and writes Hub state;
  the canvas only ever *renders* Hub state.
- **The feed is append-only.** Every meaningful step emits an event
  (`06-event-schema.md`). The feed is the audit trail and the animation source.
- **Obsidian is the world model.** Durable memory and decisions persist to the
  vault; the Hub holds only live/working state.

## 3. Relationship to the existing dashboards

| Surface | Exists at | Role in PulseOS |
|---------|-----------|-----------------|
| **PulseCore** | `tools/dashboard/pulse-core` (Next.js, :4318) | The **Canvas** — live node/edge graph, read-only, Codex-reviewed Phase 1 MVP |
| **PulseOS dashboard** | `tools/dashboard/pulseos` (Next.js, :4317) | The **Observatory** — panels: agent status, orchestration stream, health, recent notes |
| **ai-maestro** | `tools/dashboard/ai-maestro` (vendored) | Reference only — standalone product; borrow observation ideas, not its `node-pty` control surface |

**Recommendation (per Codex review):** **one host dashboard** — the PulseOS
dashboard on `:4317`. PulseCore's node-graph becomes an **embedded component**
inside it, not a competing app. No third dashboard, no rewrite. The name
"PulseOS" refers to the whole orchestration layer; `:4317` is its single UI
surface; `ai-maestro` stays reference-only. They unify on a shared event
schema and a shared read-only Hub adapter (`06-event-schema.md`).

## 4. Phasing

| Phase | Scope | Gate |
|-------|-------|------|
| **P1 — Observer** | **Fixture-data only:** local Hub state file, append-only event JSONL, schema validation, read-only Canvas, event feed, read-only transcript panels, static strand checklists, tool-audit page, phone *mock*. No live collectors. | None — fixture-only |
| **P2 — Live collectors** | Real **read-only** collectors feed the event log (GitNexus, file events, test logs). No phone, no execution. | P1 schema stable + tested |
| **P3 — Phone + approvals** | Phone reporting live (notify-only); approval surface (display + capture, no execution) | Phase 6 design signed · OpenClaw iMessage fixed |
| **P4+ — Action** | One-click strands, terminal PTY panels, autonomous/scheduled runs | Phase 6 implemented + per-action approval |

Phase 1 is the subject of `09-phase-1-observer.md`. Everything P2+ is gated;
everything P3+ is blocked until Phase 6 is signed. Per the Codex review, P1
uses **fixture data only** — no live collectors, no phone, no execution.

## 5. Safety model (binding)

- **Observe, never act.** PulseOS Phase 1–2 reads state and renders it. No
  button triggers a shell command, a write, or an agent run.
- **No destructive controls.** No delete/kill/force buttons exist in the design.
- **No autonomous loops.** No background dispatch, no cron, no self-triggering
  strands. A strand is a *checklist a human steps through* until Phase 6.
- **Codex gate not bypassed.** Plan/review stays on the Codex rail; PulseOS
  visualizes the gate, it does not remove it.
- **Parth approval not bypassed.** `human.approval.required` events *pause* a
  strand; only Parth clears them.
- **Phone is low-bandwidth.** Short summaries at defined checkpoints only —
  never a spam stream (`07-phone-reporting.md`).
- **Phase 6 stays gated.** The action layer is design-only until Parth signs
  the verdict block in `../phase-6-action-layer-design.md`.

If any later doc conflicts with this section, this section wins.
