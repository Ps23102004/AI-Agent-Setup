---
name: council-routing
description: Decide which agent(s) should handle a given task or task fragment. Returns a routing plan plus the reason. Used by the /ai-workflow command and any council loop.
---

# Skill: council-routing

A **routing decision** skill. Inputs: a task or task fragment. Output: which agents to engage, in what order, and why.

---

## Roster

| Agent          | Strengths                                                                        |
| -------------- | -------------------------------------------------------------------------------- |
| **ChatGPT**    | Prompt writing, synthesis, user-facing prose, scripts, briefs.                   |
| **Codex**      | Plans, diff review, safety calls, Helix compliance, final go/no-go.              |
| **Claude Code**| Execution: code edits, file writes, shell, tests, Obsidian writes.               |
| **Gemini**     | External research: docs, web, video, large-context, coding examples.             |
| **Grok**       | Adversarial critique, edge cases, social/X/Instagram, math/physics sanity.       |
| **RuFlo**      | *(future)* Parallel execution swarm — many small agents.                         |
| **Octogent**   | *(future)* Visual control surface for active agents.                             |
| **Pulse**      | *(future)* Health / cost / queue dashboard.                                      |

---

## Routing rules

### Send to **ChatGPT** when:
- The task needs a clean prompt or brief written.
- The deliverable is user-facing prose (script, post, email, summary).
- Another agent's output needs synthesis or rephrasing.

Skip ChatGPT when the task is purely mechanical code execution with no user-facing prose.

### Send to **Codex** when:
- A non-trivial code change is on the table → planning pass.
- A diff exists → review pass.
- A safety call is needed (Helix compliance, commit/push gate, install gate).

**Codex is never skipped** for: code edits, Helix work, personal-automation actions, global installs.

### Send to **Claude Code** when:
- Any file needs to be created, edited, or removed on disk.
- Shell commands need to run.
- Tests need to be executed.
- An Obsidian note needs to be written or appended.

Claude is the only agent that touches the filesystem. All execution flows through it.

### Send to **Gemini** when:
- The task needs external docs / specs / RFCs.
- The task involves video or large-context source material.
- The task is coding research (find an example, browse a library, scan a big codebase reference).

Skip Gemini when the task is fully internal to the user's codebase or vault.

### Send to **Grok** when:
- The plan or assumption set needs an adversarial pass.
- The task involves social media (X / Twitter / Instagram), trends, or audience reactions.
- The task involves math, physics, or quantitative sanity-checking.

Grok is optional for routine work but **strongly recommended** for irreversible or high-visibility tasks.

### Send to **RuFlo** *(future)* when:
- The work breaks naturally into independent units (codemods across many files, doc sweeps, test fixups).
- Concurrency is genuinely useful.

Until RuFlo is in place: leave the slot empty in the routing plan and proceed serially with Claude Code.

### Send to **Octogent** *(future)* when:
- Multiple agents are running and the user wants a single control surface.

Until Octogent is in place: route observability output to the user terminal.

### Send to **Pulse** *(future)* when:
- The task is "show me health / cost / queue status".
- The task is producing a daily summary.

Until Pulse is in place: emit summaries inline at the end of the loop.

---

## Output format

```
Task: <one sentence>
Type: <repo|research|content|university|gamedev|helix|personal>
Routing:
  1. <Agent> — <what they produce>
  2. <Agent> — <what they produce>
  ...
Skip: <agents not used, with one-line reason each>
Stop conditions: <any that apply>
```

---

## Defaults by task type

| Type        | Default routing                                                                     |
| ----------- | ----------------------------------------------------------------------------------- |
| `repo`      | ChatGPT → Codex → (Gemini) → (Grok) → Claude → Codex review → Claude log           |
| `research`  | ChatGPT → Gemini → (Grok) → ChatGPT synth → Claude log → Codex review              |
| `content`   | ChatGPT → Gemini → Grok → Claude store → Codex review                              |
| `university`| Gemini → ChatGPT → Claude store                                                    |
| `gamedev`   | Codex → Gemini → Claude → Codex review → Claude log                                |
| `helix`     | Codex (Helix-compliance plan) → Claude (isolated exec) → Codex Helix review → log  |
| `personal`  | ChatGPT → Claude confirm-then-act → Claude log                                     |

---

## Boundaries

- This skill **decides routing**. It does not execute.
- It does not authorize installs or destructive actions on its own.

## Top-level fallback priority

The tables above are **task-type** routing (which agent for which kind of
work). A separate, orthogonal concept — **fallback priority** (which agent to
reach for first when more than one could handle a task) — lives in
`docs/ai-os/agent-roster.md` § Canonical agent priority order. That table is
authoritative for priority; do not encode it into the routing tables above.
