# PulseOS Strand Templates

A **strand** is a reusable workflow template — the 47-Pulse "Strand Template"
idea. It captures a repeatable sequence of rail steps so a recurring job is
done the same safe way every time.

> **Codex review boundary:** in Phase 1–3 a strand is a **checklist a human
> steps through** — a human-readable template with **no executable step
> binding** and **no "run strand" button**. One-click / swarm execution of a
> strand is a Phase 6+ action capability. PulseOS *displays* a strand and
> tracks which step a task is on; it does not *run* it.

## Strand anatomy

Each step declares: `rail` · `action` (what a human/agent does) · `emits` (the
event) · `gate` (what must be true to advance). A strand pauses at any
`human.approval.required` step until Parth clears it.

## The nine strands

### 1. Helix Task Strand
For a Helix-workflow task in an isolated workspace.
`Codex` plan → `Claude` read repo + `CLAUDE.md` → `GitNexus` impact →
`Claude` execute in workspace → `Validation` tests → `Codex` Helix review →
`Memory` log. **Gate:** never spans `[sol]`/`[f2p]`/`[meta]`; Helix repos
read-only unless invoked from inside one.

### 2. AI-OS Feature Build Strand
For a feature in this repo.
`Codex` plan → `GitNexus` impact → `Claude` execute → `Validation` tests +
typecheck → `GitNexus` detect-changes → `Codex` review → commit → `Memory` log.
**Gate:** Codex review before commit; `detect_changes` before commit.

### 3. Research-to-Implementation Strand
`Research` scout the question → `Research` gather (ChatGPT/Gemini/Grok) →
`Memory` curate a note → `Codex` plan from findings → hand to the Feature
Build strand. **Gate:** separate "verified" from "needs confirmation".

### 4. GitNexus-first Coding Strand
The default for any non-trivial code edit.
`GitNexus` impact (`upstream`) → report blast radius → **warn on HIGH/CRITICAL**
→ `Claude` execute → `GitNexus` detect-changes → `Codex` review. **Gate:** no
symbol edit before its impact check.

### 5. Codex Plan-Review Strand
The gate itself, reusable standalone.
`Claude` draft plan/diff → `Codex` CLI review (`gpt-5.5`, high) → verdict
(approve/modify/block) → on `modify`/`block`, loop back. **Gate:** real Codex
CLI, never simulated; human sign-off final for governance changes.

### 6. Local-LLM Experiment Strand
`Local LLM` route a bounded task to Ollama (Qwen/DeepSeek/Gemma) → capture
**advisory** output → `Codex`/`Claude`/human review → adopt or discard.
**Gate:** local output is advisory; never approves a production change.

### 7. Obsidian Memory-Update Strand
After major work.
`Memory` draft entry (what changed, why, files, follow-ups) → operator applies
to vault + `docs/ai-os/memory/` → emit `memory.updated`. **Gate:** no secrets;
absolute dates; agents draft, operator applies.

### 8. Phone-Approval Strand
When a task needs Parth.
emit `human.approval.required` → task → `needs-human` → `Phone` send short
summary → wait → Parth replies → record decision → resume or stop. **Gate:**
P1 mock-only; live notify P3; a reply never *executes* anything pre-Phase 6.

### 9. Dashboard Event-Logging Strand
The cross-cutting strand every other strand uses.
each rail step → append a schema-valid event to `hub/feed.jsonl` → Canvas
renders it. **Gate:** append-only; events are observations, never commands.

## Strand status on the Canvas

A strand panel shows its steps as a checklist: `done` ✓ · `current` ▸ ·
`pending` ▫ · `blocked` ⊘. The current step maps to the task's status. This is
the "reusable workflow made visible" — without making it auto-executable.

## What a strand must never be (until Phase 6)

- A button that runs the whole sequence unattended.
- A binding from a step to a shell command, an agent invocation, or a write.
- A loop that re-triggers itself.
- A way to skip the Codex gate or a `human.approval.required` step.
