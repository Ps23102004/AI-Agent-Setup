---
title: AI Council Log — Template
type: template
created: 2026-05-18
tags: [ai-setup, pulseos, ai-council, log, template]
---

# AI Council Log — Template

Copy this note for each AI Council run. It is the Obsidian-memory companion to
a PulseOS `CouncilRun` record (Phase 14). PulseOS *displays* the run; this note
is where the **learning** is kept so the next session is primed.

> Council runs are observability records. Consulting the council is a human
> action — the operator runs Codex / local models / web models manually and
> records what happened. Nothing here triggers a model call.

---

## Run

- **Date:** <YYYY-MM-DD>
- **Task:** <what the council was convened to do>
- **Task kind:** <coding | debugging | research | planning | summarization | repo>
- **PulseOS run id:** <council-run-id>  ·  **Task id:** <task-id>

## Models consulted

| Rail | Role / stage | Output summary |
|------|--------------|----------------|
| <e.g. qwen> | <draft> | <one-line summary of what it produced> |
| <e.g. claude> | <execute> | <…> |
| <e.g. codex> | <review> | <…> |

## Claude review

<what Claude — the executor — verified or changed; which model outputs were
accepted / improved / rejected>

## Codex review

<Codex's verdict — approved / blocked — and why. Codex is the final gate.>

## Final decision

<the decision of record once the run is finalized>

## Feedback

<what a weak / local model got wrong, if anything — mirror from
`docs/ai-os/local-llm-feedback/`. Weakness, missing context, hallucination,
weak pattern.>

## Next improvements

<how to prime the next run — context to add, routing to adjust, a model to
prefer or avoid. Advisory notes for a human; not an instruction.>
