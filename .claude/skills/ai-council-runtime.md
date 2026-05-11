---
name: ai-council-runtime
description: Invoke the AI Council runtime sandbox (`~/AI-Agent-Setup/tools/ai-council/`) to collect independent positions from ChatGPT, Codex, Claude, Gemini, and Grok and produce a logged decision record. Used before architecture decisions, irreversible actions, cross-repo refactors, global installs, and high-visibility deliverables.
---

# Skill: ai-council-runtime

This skill is the **how-to** for the `ai-council-runtime` workflow. The workflow defines policy (when, why, what's logged). This skill defines mechanics (which file, which command, which fallback).

---

## When to invoke

Invoke automatically — without asking — when the user request matches any of these:

- "Should we…" / "Is it safe to…" / "Pick between A and B" for any decision that touches multiple components, multiple repos, or irreversible state.
- A new global install (`brew install`, `pipx`, `npm i -g`, MCP server registration).
- Cross-repo refactor planning, especially anywhere near Helix.
- A material disagreement detected between a planner-pass and a reviewer-pass within the same thread.

Invoke after **asking once** when:

- The user asks for a "plan" and the deliverable will be acted on (vs. just stored).
- The user is about to publish something (post, script, video).

Do **not** invoke for: routine bug fixes, single-file edits, formatting, reversible local experiments.

---

## Prerequisites check

Before calling the runtime:

1. `test -d ~/AI-Agent-Setup/tools/ai-council` — sandbox exists.
2. `test -f ~/AI-Agent-Setup/tools/ai-council/.env` — keys file exists (gitignored).
3. If `.env` missing → degrade to **manual mode** and tell the user.
4. Confirm context bundle excludes Helix paths (`Helix`, `[sol]`, `[f2p]`, `[meta]`).

If any prerequisite is missing, do **not** silently skip — state which one and choose between (a) manual fallback, (b) ask the user to set it up, (c) abort.

---

## Invocation (after install)

```bash
cd ~/AI-Agent-Setup/tools/ai-council
./.venv/bin/python council.py \
  --question "<one sentence>" \
  --type <repo|research|content|university|gamedev|helix|personal> \
  --context-file <path-or-stdin> \
  --mode auto    # auto chooses openrouter > direct > manual based on keys present
```

The CLI returns a JSON object with `positions[]`, `decision`, `dissents[]`, and `run_file`.

> Until `council.py` exists, treat every invocation as **manual mode** (see below).

---

## Manual fallback (always available)

When mode is manual, do the following inside Claude itself:

1. Build the role packets (one per council member) as JSON blocks.
2. Print them to the user with copy-paste headers:

   ```
   --- BEGIN ROLE: <Role> ---
   <packet JSON>
   --- END ROLE ---
   ```

3. Wait for the user to paste replies back, one per role, in matching blocks.
4. Parse replies into the position structure (`recommendation`, `top_risk`, `confidence`, `dissents_with`).
5. As chair, write the decision record (see workflow Step 5).
6. Save the run to `~/AI-Agent-Setup/tools/ai-council/runs/<timestamp>.json` and mirror to Obsidian via the `obsidian-log` skill.

Never ask the user to paste API keys into the chat. Keys belong in `.env`, never in conversation.

---

## Input contract

```yaml
question: string              # one sentence
task_type: enum               # repo|research|content|university|gamedev|helix|personal
context_files: list[string]   # absolute paths, must not include Helix paths
context_text:  string         # optional inline context (≤8KB recommended)
roster: list[string]          # default: [ChatGPT, Codex, Claude, Gemini, Grok]
override_models: map          # optional, e.g. {"Grok": "xai/grok-4-heavy"}
mode: enum                    # auto|openrouter|direct|manual
```

---

## Output contract

```yaml
mode: openrouter|direct|manual
roster_status:
  ChatGPT: ok|unavailable
  Codex:   ok|unavailable
  Claude:  ok|unavailable
  Gemini:  ok|unavailable
  Grok:    ok|unavailable
positions:
  - role: ChatGPT
    recommendation: string
    top_risk: string
    confidence: low|medium|high
    dissents_with: string|null
decision: string
dissents: list[string]
reason: string
next_step: string
run_file: string              # absolute path
obsidian_note: string         # absolute path
```

---

## Logging contract

After every run, Claude (as chair) writes the decision record to:

- `~/AI-Agent-Setup/tools/ai-council/runs/<ISO-timestamp>.json` — machine record (gitignored).
- Obsidian via `obsidian-log`:
  - Setup-level decisions → `AI Setup/04 - Installation Log.md` (append as a decision entry).
  - Phase-level architecture decisions → `AI Setup/09 - AI Council Runtime Plan.md`.
  - Project-level decisions → the project journal.

Each Obsidian entry must include the run-file path so the JSON and the prose stay linked.

---

## Boundaries

- This skill does **not** authorize installs. It can recommend; the install gate is `tool-install-check`.
- This skill does **not** execute the decided plan. Execution is `claude-operator` / `/ai-workflow`.
- This skill does **not** read or write Helix content. If Helix appears in context, halt.
- This skill does **not** ratify destructive shared-system actions on its own.

---

## Related

- Workflow: `~/AI-Agent-Setup/.claude/workflows/ai-council-runtime.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/council-routing.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/ai-council-review.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-log.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/tool-install-check.md`
- Sandbox: `~/AI-Agent-Setup/tools/ai-council/README.md`
- Plan: `AI Setup/09 - AI Council Runtime Plan.md`
