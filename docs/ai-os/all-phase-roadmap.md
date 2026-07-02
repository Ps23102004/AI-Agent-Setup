# AI OS — All-Phase Master Roadmap

The Codex-reviewed master roadmap for Parth's AI Operating System, Phase 2A
through final production hardening. Produced by the real Codex CLI
(`gpt-5.5`, high reasoning effort) acting as top-level planner.

**Core principle:** action / control / autonomy capabilities are *planned but
deferred*. Every phase that grants execution power is gated behind an explicit
safety phase first — **Phase 6, the Action-Layer Safety Model**.

## Phase order — summary

| Phase | Name | Status |
|-------|------|--------|
| 2A | Agent Development Kit Foundation | **Implementable now — docs/templates only** |
| 2B | Governance & Safety Specification | Docs/templates only |
| 2C | MCP Skeleton Infrastructure | Skeleton only (after 2B) |
| 2D | Read-Only MCP Servers | After 2C |
| 3 | Obsidian / RAG Memory Layer | After 2D |
| 4 | Local LLM Routing & Delegation | After 3 |
| 5 | PulseCore Read-Only Orchestration View | After 2D / 4 |
| 6 | **Action-Layer Safety Model** | **Required gate before any action** |
| 7 | Limited MCP Action Servers | Deferred (after 6) |
| 8 | RuFlo Integration | Read-only first; execution after 6 + 7 |
| 9 | Octogent Integration | Read-only first; sessions after 6 + 7 |
| 10 | Hermes (OpenClaw) External IO | Read-only first; IO after 6 |
| 11 | Multi-Agent Governance Runtime | Deferred (after 6 + 7) |
| 12 | Controlled Autonomy Experiments | Deferred — sandbox only |
| 13 | Production Hardening | Final deferred phase |

## Phases — detail

### Phase 2A — Agent Development Kit Foundation
Inert repo structure for reusable agents, skills, commands, hooks, MCP docs,
RAG docs. **Gate:** Phase 1 dashboards stay read-only; no executable control
path. **Exit:** templates labeled inert; no hooks registered; no server
auto-starts. Status: implementable now, docs/templates only.

### Phase 2B — Governance & Safety Specification
Defines the mandatory safety contract: agent authority model, approval matrix,
scope model, audit-log schema, kill-switch design, action lifecycle
(propose → review → approve → execute → verify → log). **Gate:** 2A merged and
confirmed inert. **Exit:** every future action phase has a named gate; no
implementation grants execution power. Docs/templates only.

### Phase 2C — MCP Skeleton Infrastructure
MCP server layout, tool-naming conventions, capability manifests, mock/read-only
contracts, test fixtures proving tools are inert. **Gate:** 2B defines MCP
capability classes. **Exit:** servers expose metadata/health only; no writes,
shell, or network mutation. Skeleton only.

### Phase 2D — Read-Only MCP Servers
Read-only adapters: GitNexus, Obsidian search, PulseOS, PulseCore, Ollama
inventory, Hermes (OpenClaw) status, RuFlo/Octogent status. **Gate:** skeleton tests
prove no mutation. **Exit:** all tools pass read-only tests; mutation attempts
fail closed.

### Phase 3 — Obsidian / RAG Memory Layer
RAG v1 keyword/BM25 → v2 embeddings → v3 hybrid + recency + attribution → v4
graph-aware (Obsidian links + GitNexus). Memory quality rules. **Gate:**
read-only MCP stable; vault scope explicit. **Exit:** retrieval returns cited
notes; no automatic Obsidian writes; no private paths indexed.

### Phase 4 — Local LLM Routing & Delegation
Model registry, task taxonomy, risk-based routing, evaluation harness. **Gate:**
RAG outputs source-attributed; governance defines model authority as advisory.
**Exit:** local LLMs invoked through controlled interfaces; output labeled
advisory; no LLM calls shell / action tools / Hermes (OpenClaw) / RuFlo / Octogent.

### Phase 5 — PulseCore Read-Only Orchestration View
Live graph of all agents/tools, proposed-action nodes, risk labels,
approval-state visualization. **Gate:** MCP read-only + routing stable. **Exit:**
PulseCore shows state and proposals only; any action UI hidden/disabled/stubbed;
tests prove PulseCore cannot invoke execution.

### Phase 6 — Action-Layer Safety Model  *(required gate before any action)*
Append-only audit log, approval service, scope tokens (filesystem/shell/network/
Obsidian/MCP/Hermes (OpenClaw)/RuFlo/Octogent), per-action dry-run, kill switch, rate
limits, session boundaries, deny-by-default policy engine, rollback notes.
**Exit:** no action executes without scope + approval + actor + target + reason
+ audit entry; kill switch halts queued/running actions; unsafe requests fail
closed.

### Phase 7 — Limited MCP Action Servers
Narrow approved actions: file server (approved paths), git server (status/diff/
stage first), Obsidian write server (approved notes), shell server (allowlist).
**Gate:** Phase 6 fully implemented and tested; human approval for all actions.
Deferred, action-capable.

### Phase 8 — RuFlo Integration
Read-only first (inspect config, jobs, file telemetry, worker status). Governed
execution later (approved parallel jobs through Phase 6 controls, per-worker
scopes, audit IDs). Read-only after 2D; execution after 6 + 7.

### Phase 9 — Octogent Integration
Read-only first (health, specialist inventory, API status — no auto-start).
Specialist execution later (approved, scoped, transcript-logged, timed-out
sessions). Read-only after 2D; execution after 6 + 7.

### Phase 10 — Hermes (OpenClaw) External IO
Read-only channel inventory + inbound event viewer first. Approved outbound
messages later. Inbound command handling much later (auth, replay protection,
rate limits, allowlisted intents, human confirmation). Read-only after 2D;
action after 6.

### Phase 11 — Multi-Agent Governance Runtime
Agent identity registry, role permissions, reviewer assignment, approval queues,
mandatory GitNexus impact checks before edits, audit-log integration. **Gate:**
Phase 6 primitives exist. **Exit:** agents cannot self-promote authority;
execution requires the right role + approval.

### Phase 12 — Controlled Autonomy Experiments
Sandbox workspaces, synthetic tasks, budget/time limits, no production
credentials, automatic stop conditions, human review before merge/IO. **Gate:**
governance runtime enforcing roles; kill switch + audit proven. Deferred.

### Phase 13 — Production Hardening
Threat model, secrets management, AuthN/AuthZ, audit-log retention + tamper
resistance, backup/restore, dependency pinning, service supervision, health
checks, incident runbooks, DR drill, red-team review. Final deferred phase.

## System roles

- **Claude Code** — primary implementation agent; edits files only under explicit task scope and governance.
- **Codex** — top-level planner, reviewer, and safety critic.
- **GitNexus** — code intelligence: impact analysis, symbol context, execution flows, change-scope verification.
- **Obsidian** — durable human-readable memory vault.
- **Local LLMs** — advisory local inference pool; no direct authority.
- **MCP** — typed tool boundary; read-only tools first, scoped approved actions later.
- **PulseCore** — live orchestration graph + proposal surface; read-only until the action safety model exists.
- **PulseOS** — monitoring dashboard for health and telemetry.
- **RuFlo** — dormant parallel/swarm execution substrate; telemetry first, approved scoped execution later.
- **Octogent** — dormant specialist terminal layer; status/inventory first, approved scoped sessions later.
- **Hermes** (OpenClaw) — external IO gateway; read-only channel visibility first, approved IO later.

## Data and control flow

- **Read-only flow:** `systems → read-only MCP adapters → PulseOS/PulseCore → Codex/Claude review → Obsidian notes`
- **Planning flow:** `user → Codex/Claude → GitNexus + Obsidian/RAG + local LLMs → proposal → human review`
- **Future action flow:** `proposal → risk classification → scope token → approval → action MCP/RuFlo/Octogent/Hermes(OpenClaw) → audit log → PulseCore/PulseOS verification`

PulseCore must not directly execute. It displays proposed actions, approval
state, scopes, risk, and logs. Execution happens only through the governed
action layer after Phase 6.

## Multi-agent governance

- **Reviewer:** Codex reviews plans, risks, architecture, scope; GitNexus supplies mandatory impact/change-scope evidence.
- **Approver:** Parth approves any action-capable phase, high-risk change, external IO, shell execution, or autonomy experiment. Low-risk docs/templates use normal repo review.
- **Executor:** Claude Code may execute repo changes when scoped. MCP action servers, RuFlo, Octogent, and Hermes (OpenClaw) may execute only after Phase 6 and only with approval, scope, and audit.
- **Audit:** every action-capable operation logs actor, reviewer/approver, tool, target, scope, reason, inputs, outputs, timestamp, result, diff/hash, and kill-switch status. Logs are append-only / tamper-evident before production.

## Minimum viable vs full vs stretch

- **Minimum viable AI OS:** Phases 2A–5 — read-only observatory, ADK, read-only MCP, RAG memory, advisory local LLMs, PulseCore read-only view. Genuinely useful with zero execution risk.
- **Full AI OS:** + Phases 6–11 — the action-layer safety model and governed, audited execution across MCP / RuFlo / Octogent / Hermes (OpenClaw).
- **Stretch / future:** Phases 12–13 — controlled autonomy experiments and production/cloud hardening.

**Avoiding a pretty dashboard with no execution layer:** the roadmap front-loads
real read-only value (Phases 2D–5) and treats Phase 6 as the *mandatory*
unlock — not a dashboard button — for any execution. **Avoiding unsafe
autonomy:** autonomy (Phase 12) is sandbox-only, after governance (11) is
enforcing roles and the kill switch is proven.
