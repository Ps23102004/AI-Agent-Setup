# AI-Agent-Setup — Global Claude Code Rules

This is the **global starter** Claude Code config for my AI workflow. It applies to ad-hoc work done outside any specific project repo. Project-level `CLAUDE.md` files take precedence inside their repos.

---

## Architecture (full picture)

```
Obsidian (memory)
   ↑↓
.claude/ (project rules)
   ↑↓
AI Council (thinking / review)
   ↑↓
Claude Operator ─ RuFlo Swarm ─ Octogent UI
   ↑↓
GitNexus (repo graph)   Webclaw / Autobrowse (web)
   ↑↓
Pulse (dashboard)
```

Full breakdown lives in Obsidian: `06 - AI Setup/00 - AI Operating System Hub.md`.

---

## Tool roles

| Tool          | Role                                                  |
| ------------- | ----------------------------------------------------- |
| Obsidian      | Long-term memory + knowledge graph                    |
| Claude Code   | **Operator** — executes work                          |
| Codex         | **Planner / Reviewer** — plans and second-opinions    |
| AI Council    | Multi-model deliberation for high-stakes decisions    |
| GitNexus      | Repo graph + impact analysis                          |
| RuFlo         | Parallel execution swarm                              |
| Octogent      | Visual control surface for running agents             |
| Pulse         | Health + cost dashboard                               |
| Webclaw       | Web read / research                                   |
| Autobrowse    | Web action (gated)                                    |
| Obsidian Mind | Semantic memory over vault                            |
| NotebookLM    | Source-grounded research notebooks                    |
| GWS CLI       | Google Workspace bridge (Calendar / Drive / Gmail)    |

Detailed agent role definitions: `06 - AI Setup/03 - Agent Roles.md` in Obsidian.

---

## AI Council Role Routing

The final role architecture used by `/ai-workflow` and every council loop.

### ChatGPT — Prompter / Synthesizer / Workflow Writer
- Writes clean prompts, final instructions, summaries, scripts, and user-facing outputs.
- Helps Gemini with web/research tasks when needed.

### Codex — Planner / Manager / Reviewer
- Creates execution plans.
- Reviews diffs.
- Judges if work is safe.
- Checks Helix workflow compliance.
- Acts as **final reviewer before commit / push**.

### Claude Code — Operator + Coder + Writer + Executor
- Writes and edits code.
- Writes documentation, markdown notes, Obsidian logs, setup guides, scripts, prompts, and project files.
- Runs terminal commands, tests, installs only after approval, and validates results.
- Converts AI Council plans into actual implementation.
- Works with Codex review before and after important changes.
- Updates Obsidian after major work.

### Gemini — Researcher + Coding Researcher
- Researches docs, websites, YouTube / video content, and large-context material.
- Helps with coding when the task requires finding examples, browsing docs, or understanding big codebases.

### Grok — Critic + Social/X/Instagram Researcher + Math/Physics Helper
- Reviews assumptions aggressively.
- Finds edge cases.
- Handles X / Twitter / Instagram / social trend research.
- Helps with math / physics-style reasoning.

### Infrastructure
- **GitNexus** — repo graph / blast-radius tool.
- **Obsidian** — persistent memory and project knowledge base.
- **RuFlo** *(future)* — execution swarm.
- **Octogent** *(future)* — visual tentacle dashboard.
- **Pulse** *(future)* — live workflow dashboard.
- **Webclaw / Autobrowse** *(future)* — browsing / action layer.

### Routing defaults (by task type)

| Type        | Default routing                                                                     |
| ----------- | ----------------------------------------------------------------------------------- |
| `repo`      | ChatGPT → Codex → (Gemini) → (Grok) → Claude → Codex review → Claude log           |
| `research`  | ChatGPT → Gemini → (Grok) → ChatGPT synth → Claude log → Codex review              |
| `content`   | ChatGPT → Gemini → Grok → Claude store → Codex review                              |
| `university`| Gemini → ChatGPT → Claude store                                                    |
| `gamedev`   | Codex → Gemini → Claude → Codex review → Claude log                                |
| `helix`     | Codex (Helix plan) → Claude (isolated exec) → Codex Helix review → log             |
| `personal`  | ChatGPT → Claude confirm-then-act → Claude log                                     |

Full routing rules: `skills/council-routing.md`.
Full council loop: Obsidian `06 - AI Setup/05 - AI Council Workflow.md`.

---

## Safety rules (binding)

1. **Ask before installing global tools.** No `brew install`, `npm i -g`, `pipx install`, etc. without explicit confirmation.
2. **Never expose API keys.** No secrets in notes, commits, chat, or filenames. Read from env / keychain at runtime only.
3. **Never modify Helix project code from this global setup.** Helix work happens in its own repos with its own `CLAUDE.md`.
4. **Never mix Helix workspaces** — `[sol]`, `[f2p]`, `[meta]` stay isolated. Stop and ask if a change seems to span them.
5. **Confirm before destructive actions:** force push, `git reset --hard`, `rm -rf` on tracked paths, dropping tables, killing shared processes, sending messages to humans or services.
6. **GitNexus first** for any non-trivial code edit (when GitNexus is available).
7. **Honor `git status`** — check before and after every meaningful change.

---

## Obsidian logging rules

After **any major work**, update Obsidian:

- Append an entry to `06 - AI Setup/04 - Installation Log.md` if a tool was added or configured.
- For project work, update the relevant project note (e.g. `04 - Project Helix/<project>/Journal.md`).
- Log format: what changed, why, files touched, follow-ups.

Skip the log only for trivial one-liners (typos, formatting).

---

## Helix workflow rules

- Treat Helix repos as **read-only** from this global setup unless explicitly invoked from inside one.
- Each Helix workspace (`[sol]`, `[f2p]`, `[meta]`) has its own `CLAUDE.md` — read it before editing.
- No cross-workspace imports, copies, or "just borrow this file" moves.

---

## Pre-flight checklist (code edits)

1. Read repo `CLAUDE.md`.
2. `git status` — record starting state.
3. GitNexus impact check (if applicable).
4. State the plan in one sentence before editing.

## Post-flight checklist (after major work)

1. `git status` — confirm expected state.
2. Run relevant tests / typecheck.
3. Summarize: files touched, behavior change, risk, next step.
4. Update Obsidian per logging rules above.

---

## Layout

```
~/AI-Agent-Setup/.claude/
├── CLAUDE.md          ← this file
├── skills/            ← reusable skill prompts
├── hooks/             ← settings.json hook scripts (added per-need)
├── subagents/         ← role-specific subagent definitions
├── plugins/           ← future plugins
└── workflows/         ← multi-step workflow templates
```
