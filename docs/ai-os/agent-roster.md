# AI OS — Curated Agent Roster

The **minimal, curated** agent set for Parth's AI workflow — eight roles, each
mapped to its concrete implementation. This is deliberately small. Large
"agency" packs of 100+ agents are inspiration, not architecture; see
`research/instagram-ai-workflow-audit.md`.

Two kinds of entry below:

- **Native subagent** — a delegatable Claude Code subagent in `.claude/agents/`.
  Phase 2A: every native agent is **read-only** (`tools: Read, Grep, Glob`).
- **Role** — a responsibility fulfilled by an external runtime (Codex CLI,
  Claude Code itself, the local-LLM router). Not a delegatable subagent.

| # | Role | Implementation | Kind |
|---|------|----------------|------|
| 1 | Codex Planner / Reviewer | Codex CLI + `codex-reviewer` agent | Role + native |
| 2 | Claude Operator | Claude Code runtime | Role |
| 3 | GitNexus Code Cartographer | `repo-explorer` agent + GitNexus MCP | Native + tool |
| 4 | Test Validator | `test-planner` agent | Native |
| 5 | Obsidian Memory Curator | `docs-logger` agent | Native |
| 6 | Research Scout | `research-scout` agent + Gemini/Grok | Native + role |
| 7 | Local LLM Fallback | `ai-os-llm-router` runtime | Role |
| 8 | Workflow Critic | `workflow-critic` agent + Grok | Native + role |
| + | Helix Operator | `helix-operator` agent | Native |

---

## Canonical agent priority order (2026-07-02)

This is a different axis from the numbered roster above (which is
**role**-based — who does *what*). This table is **fallback/preference**
order — which agent to reach for first when more than one could plausibly
handle a task, independent of role. **This table supersedes any conflicting
priority implied elsewhere in this repo** — `.claude/CLAUDE.md`,
`.claude/skills/council-routing.md`, and `docs/ai-os/pulseos/30-provider-rails.md`
describe *task-type* routing (which is orthogonal) and should defer to this
table for top-level fallback order.

| Priority | Agent | Note |
|---|---|---|
| 1 | Claude | Operator/executor — the default. |
| 2 | GLM-5.2 | Newly registered provider — descriptive metadata only, no live API call wired (see `docs/ai-os/pulseos/30-provider-rails.md`). |
| 3 | Gemini | The closest real model id anywhere in this repo is `gemini-3-pro` (`tools/ai-council/.env.example`, `.claude/workflows/ai-council-runtime.md`) — no `gemini-3.1` id exists. If a `gemini-3.1`-class model is released and should replace `gemini-3-pro`, update this row and the config together; don't let them drift apart. |
| 4 | Codex | Demoted from its earlier tier-1 "planner/manager" role — the ChatGPT/Codex subscription backing the CLI has lapsed since January, and Codex has been silently reporting as "online" whenever the binary is merely installed. See the Codex health check in `tools/dashboard/pulseos/app/api/status/route.ts`, which now distinguishes not-installed / unauthenticated / authenticated-but-quota-at-risk instead of collapsing them into one state. |

Reordering this table does **not** change Codex's role in the numbered roster
above (§1, "Planner / Reviewer") — that's a description of what Codex is *for*
when it's healthy and available, not a claim about current standing. Restore
Codex to priority 1 once its subscription/authentication is confirmed working
again.

---

## 1. Codex Planner / Reviewer — *Tier 1*

- **Purpose:** Plan risky/complex work and review it before commit; the final
  safety gate.
- **When to use:** Before any non-trivial code change, governance change, or
  multi-step task; before every commit/push of risky work.
- **Inputs:** Task description, diff, design doc, or plan.
- **Outputs:** Execution plan, or a review verdict (approve / modify / block)
  with risks and findings.
- **Implementation:** The real Codex CLI —
  `codex -m gpt-5.5 -c model_reasoning_effort=high exec "<PROMPT>"`. The
  `codex-reviewer` native agent is an in-Claude read-only proxy for quick
  passes; the CLI is authoritative for pre-commit/pre-push judgement.
- **Forbidden:** Editing or executing code; being *simulated* by Claude — Claude
  must run the real CLI, never role-play Codex.
- **Safety checks:** For governance/safety changes Codex may critique but
  **human sign-off is final** — Codex never self-certifies the control plane.
- **Relationships:** Plans → Claude executes. Reviews ← Claude's diffs. Pulls
  impact evidence from GitNexus.

## 2. Claude Operator — *executor*

- **Purpose:** Execute scoped work — edit files, write docs/logs, run tests and
  commands after approval, convert plans into implementation.
- **When to use:** Every execution step, after a plan exists and (for risky
  work) after the Codex gate.
- **Inputs:** A reviewed plan, explicit task scope.
- **Outputs:** File edits, commits (no push unless asked), test results, logs.
- **Implementation:** Claude Code itself — the runtime in this session. Not a
  delegatable subagent. Legacy role doc: `.claude/subagents/claude-operator.md`.
- **Forbidden:** Acting outside explicit task scope; self-approving risky work;
  pushing without being asked; live action execution outside governance;
  bypassing the Codex or GitNexus gates.
- **Safety checks:** `git status` before/after; GitNexus impact before code
  edits; honor every CLAUDE.md safety rule.
- **Relationships:** Receives plans from Codex; uses GitNexus; delegates to
  native agents; logs to Obsidian via the Memory Curator.

## 3. GitNexus Code Cartographer

- **Purpose:** Map the repo — locate code, trace flows, compute blast radius.
- **When to use:** Before editing any non-trivial symbol; when exploring
  unfamiliar code; before commit (change-scope check).
- **Inputs:** A symbol name, a concept, or a question about the codebase.
- **Outputs:** Impact report (callers, affected flows, risk), symbol context,
  execution-flow traces, change scope.
- **Implementation:** `.claude/agents/repo-explorer.md` + the GitNexus MCP
  tools (`impact`, `context`, `query`, `detect_changes`).
- **Forbidden:** Editing or running anything (read-only).
- **Safety checks:** Flag HIGH/CRITICAL risk to the user before edits proceed.
- **Relationships:** Feeds impact evidence to Codex and the Operator.

## 4. Test Validator

- **Purpose:** Plan test coverage and identify untested paths for a change.
- **When to use:** Whenever a change touches behaviour and needs coverage.
- **Inputs:** Changed code, existing tests.
- **Outputs:** Coverage-gap list, proposed test cases with target files, edge
  cases.
- **Implementation:** `.claude/agents/test-planner.md`.
- **Forbidden:** Running tests (Phase 2A: a Bash capability gated to a later
  phase); claiming a test passed/failed.
- **Safety checks:** Reports a plan only — never an execution result.
- **Relationships:** Plan goes to the Operator (who runs tests after approval)
  and to Codex (review input).

## 5. Obsidian Memory Curator

- **Purpose:** Draft clean documentation, install-log entries, and memory
  records.
- **When to use:** After major work, to produce the Obsidian log entry and
  memory updates.
- **Inputs:** What was done, files touched, results.
- **Outputs:** Ready-to-paste drafts (install log, decision records, notes).
- **Implementation:** `.claude/agents/docs-logger.md`.
- **Forbidden:** Writing the vault directly (drafts only — the Operator
  applies, with user oversight); including secrets or private note contents.
- **Safety checks:** Absolute dates; factual (what was done + verified, not
  intent).
- **Relationships:** Drafts → Operator applies to the vault and `memory/`.

## 6. Research Scout

- **Purpose:** Plan and scope research — what to find, where, and what counts
  as a credible source.
- **When to use:** Research tasks, doc lookups, evaluating a tool or library.
- **Inputs:** A research question or topic.
- **Outputs:** A research plan — questions, candidate sources, what to capture,
  a synthesis outline. Findings are captured by the Operator/Curator.
- **Implementation:** `.claude/agents/research-scout.md`; deeper web/video
  research routes to the Gemini/Grok layer.
- **Forbidden:** Browsing or fetching as an action; presenting unverified
  claims as fact; live web action.
- **Safety checks:** Separate "verified" from "needs confirmation"; cite
  sources.
- **Relationships:** Plan → research layer executes read-only → Curator logs.

## 7. Local LLM Fallback

- **Purpose:** Advisory local inference — coding drafts, reasoning/debug
  critique, lightweight fallback when offline or cost-sensitive.
- **When to use:** Draft-quality help where a local model suffices and no
  production approval is needed.
- **Inputs:** A scoped task prompt + risk class.
- **Outputs:** **Advisory** draft output, explicitly labelled as such.
- **Implementation:** `ai-os-llm-router` (Ollama, loopback-only) — see
  `.claude/skills/local-llm-routing/`. Suggested models: Qwen-Coder (coding
  drafts), a DeepSeek-R1-class model (reasoning/debug critique),
  Gemma-class (lightweight fallback).
- **Forbidden:** Approving production changes alone; calling shell/action
  tools, Hermes (OpenClaw), RuFlo, or Octogent; being treated as authoritative.
- **Safety checks:** Output is advisory — Codex/Claude/human review still
  required before anything ships.
- **Relationships:** Drafts feed the Operator; never bypasses the Codex gate.

## 8. Workflow Critic

- **Purpose:** Aggressively critique plans and changes — find scope creep,
  governance violations, missed safety gates, unsafe assumptions.
- **When to use:** Before committing to a plan; auditing workflow/governance
  compliance; second-opinion on risk.
- **Inputs:** A plan, a workflow doc, or a proposed change.
- **Outputs:** A critique — risks, edge cases, governance gaps, a
  keep/fix/block recommendation.
- **Implementation:** `.claude/agents/workflow-critic.md`; the Grok role
  supplies aggressive assumption-checking.
- **Forbidden:** Editing or executing; approving its own findings as final.
- **Safety checks:** Defers final safety judgement to Codex + human sign-off.
- **Relationships:** Critique → Codex (review input) and the Operator.

## + Helix Operator

- **Purpose:** Plan and trace a Helix-workflow task in an isolated workspace.
- **Implementation:** `.claude/agents/helix-operator.md` (read-only in Phase
  2A). **Forbidden:** spanning Helix workspaces (`[sol]` / `[f2p]` / `[meta]`);
  editing Helix repos from the global setup.

---

## Why only eight

The mission filter rejected installing large agent packs. Eight curated roles
cover plan, execute, map, test, remember, research, fallback, and critique —
the full loop — with no duplication. New agents are added only when a real
recurring gap exists, and every native agent stays read-only until Phase 6.

`.claude/subagents/` holds the **legacy** AI Council role docs. It is left
untouched; reconciling it into this roster is a future (Phase 2B) task.
