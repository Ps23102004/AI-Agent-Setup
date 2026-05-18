# PulseOS Canvas (NeuralOS-equivalent dashboard)

47 Pulse's "NeuralOS" is a canvas overlay on the host OS. Parth PulseOS
**descopes that to a browser dashboard** — same idea (a live graph you read at
a glance), none of the OS-overlay surface area or risk. The Canvas already
exists as **PulseCore** (`tools/dashboard/pulse-core`); this doc is its design
spec, not a new app.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│  PulseOS Canvas                              [task: …]  ● live │
├───────────────────────────────────────┬──────────────────────┤
│                                        │  LIVE FEED           │
│            NODE GRAPH                  │  ──────────────────  │
│                                        │  10:02 codex.plan…   │
│      (task node centered;              │  10:03 claude.exec…  │
│       rails + tools around it;         │  10:05 test.passed   │
│       projects on the outer ring)      │  10:06 approval req… │
│                                        │  ──────────────────  │
├───────────────────────────────────────┴──────────────────────┤
│  SESSION PANELS (read-only transcripts)   │  PROJECT PANELS    │
│  [Claude] [Codex] [Local LLM]             │  Helix · AI OS ·   │
│  scrollback only — no input box           │  AirQ · Devtanya … │
└────────────────────────────────────────────────────────────────┘
```

## Nodes

| Node kind | Examples | Comes from |
|-----------|----------|------------|
| **Task** | the current task (centered) | Hub `tasks.json` |
| **Agent** | Codex, Claude, Gemini, Grok, ChatGPT | Hub `agents.json` |
| **Tool** | GitNexus, Obsidian, Local LLM, OpenClaw, RuFlo, Octogent | Hub `agents.json` |
| **Project** | Helix, AI OS, Air Quality, Devtanya, university | Hub `projects.json` |
| **File** | files touched this run | `file.touched` events |

The **current task is the center node**; rails and their tools orbit it;
projects sit on the outer ring. This is the "simplified brain": task at the
core, capability rails around it.

## Edges

| Edge | Meaning | Animates on |
|------|---------|-------------|
| **handoff** | work passed rail → rail | `agent.handoff` |
| **dependency** | task needs another task/tool first | task graph |
| **communication** | a message/result moved between nodes | `agent.message` |

Edges **animate only when a real event flows** — no synthetic telemetry, no
fake "activity". A still graph means a still system. (PulseCore already
enforces this rule.)

## Node status

The six task states plus tool-liveness states:

`idle` · `running` · `blocked` · `needs-human` · `reviewing` · `done`
— and for tools: `online` · `degraded` · `offline` · `dormant` (built, not
running) · `unknown`. Offline/dormant nodes are always labelled, never hidden.

## Live feed

The append-only event stream (`hub/feed.jsonl`) rendered newest-first,
filterable by rail/project/event-type. This is the "live feed" concept —
it doubles as the audit trail. Each row: time · event type · rail · summary.

## Session panels — read-only

Pop-out panels showing the **transcript** of a Claude / Codex / local-LLM
session. **Phase 1–3: read-only scrollback.** There is no input box, no PTY,
no filesystem binding. 47 Pulse's full-PTY pop-out terminals are a Phase 6+
action capability — explicitly **not** in this design's early phases.

## Project panels

One card per project (Helix, AI OS, Air Quality, Devtanya, university work):
name, current task count, status roll-up, link to its Obsidian note. Clicking
a project filters the graph and feed to that project.

## Hard rules for the Canvas

- **Renders Hub state — never mutates it.** The Canvas is a pure view.
- **No action controls.** No run/kill/delete/deploy buttons. No button issues
  a shell command or starts an agent.
- **No synthetic data.** If a data source is missing, show an honest
  placeholder — never invent activity.
- **One Canvas.** PulseCore *is* the Canvas. Do not build a competing graph
  app; extend PulseCore.
