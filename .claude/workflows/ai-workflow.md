---
name: ai-workflow
trigger: /ai-workflow
description: Reusable end-to-end workflow. Classify a task, route it through the AI Council, run repo pre-flight, execute, review, log to Obsidian.
---

# Workflow: /ai-workflow

The canonical loop for any non-trivial task. Claude Code runs this; the other council members are consulted as roles, not separate processes.

**This is the single canonical entry point.** For any non-trivial task — code edits, research briefs, project work, personal automation — start with `/ai-workflow`. Do not chain `/codex:rescue`, `/ultrareview`, or other slash commands as substitutes; they may appear inside this loop but not in place of it.

**Binding completion gate:** Codex review (Step 6) MUST land an explicit `approve` / `request-changes` / `block` verdict before the Obsidian log (Step 7) is written. The verdict is a required field in the log entry. Logging before Codex returns = the workflow has not completed.

---

## Trigger

`/ai-workflow <task description>`

Optional inline flags:
- `--repo <path>` — target repo
- `--type <repo|research|content|university|gamedev|helix|personal>`
- `--helix` — force Helix discipline
- `--note <vault-path>` — pin the Obsidian destination

---

## Inputs required

Before starting, Claude Code must have:

1. A one-sentence task description.
2. Task type (classified in Step 1 if not given).
3. Target repo path (if type is `repo`, `gamedev`, or `helix`).
4. Target Obsidian destination (defaults to the relevant project journal or `06 - AI Setup/04 - Installation Log.md`).

If any required input is missing, **ask once, then proceed** with stated defaults.

---

## Step 1 — Task classification

Pick exactly one type:

| Type         | When to pick                                                                |
| ------------ | --------------------------------------------------------------------------- |
| `repo`       | Code change in a non-Helix repo                                             |
| `research`   | Docs / web / video / large-context research; output is a brief              |
| `content`    | Scripts, posts, prompts, video/audio plans; output is creative              |
| `university` | Coursework, study notes                                                     |
| `gamedev`    | Unity / Godot / engine work (text assets only)                              |
| `helix`      | Project Helix — **isolated workflow**, never mix workspaces                 |
| `personal`   | Calendar / Drive / Gmail / shell automation                                 |

Default if ambiguous and a repo path is provided: `repo`. Otherwise: ask.

---

## Step 2 — Council routing

Based on type, run these roles (in this order, in-thread):

```
repo       → ChatGPT brief → Codex plan → (Gemini docs) → (Grok edges) → Claude exec → Codex review → log
research   → ChatGPT brief → Gemini research → (Grok social) → ChatGPT synthesis → Claude log → Codex review
content    → ChatGPT brief+script → Gemini refs → Grok critique → Claude store → Codex review
university → Gemini sources → ChatGPT rewrite → Claude store
gamedev    → Codex plan → Gemini examples → Claude exec → Codex review → log
helix      → Codex Helix-compliance plan → Claude exec (isolated) → Codex Helix-review → log
personal   → ChatGPT phrasing → Claude confirm-then-act → log
```

Roles can be skipped only if their input is clearly not needed. **Codex is never skipped** for code, Helix, or personal actions.

See: `~/AI-Agent-Setup/.claude/skills/council-routing.md` for the full routing rules.

---

## Step 3 — Repo pre-flight (if applicable)

For `repo`, `gamedev`, `helix`:

1. `cd` into the repo.
2. `git status` — capture starting state. Halt if dirty in an unrecognized way.
3. Read repo `CLAUDE.md`.
4. **GitNexus**:
   - `gitnexus analyze` if the repo isn't indexed.
   - `gitnexus serve` if more than one edit is expected.
   - Impact analysis on every target symbol.
   - If GitNexus is unavailable: state that explicitly and ask before continuing.
5. Inspect surface files: `README.md`, manifest (`package.json` / `pyproject.toml` / `Cargo.toml` / `Gemfile`), build files.

---

## Step 4 — Obsidian lookup

Search the vault for related notes **before** writing or coding:

- `06 - AI Setup/` for active rules and roadmap state.
- `04 - Project Helix/` for Helix work.
- `03 - Projects/` for general projects.
- `05 - AI Workflow/` for past decisions.
- `02 - University/` for course context.

Quote any relevant findings back to the user in one block before proceeding.

---

## Step 5 — Execution (Claude Code as coder / writer / operator)

1. State the plan in one sentence before editing.
2. Smallest viable change. No drive-by refactors.
3. No new files unless required.
4. Run tests / typecheck / lint after the change.
5. For content: write into the Obsidian destination. For research: write a structured brief. For repo: edit code.

---

## Step 6 — Review (Codex) — binding gate

Codex reads the **full diff or output**, not just the last hunk, and returns one of:

- **Approve** — proceed to log + (if applicable) commit.
- **Request changes** — specifics. Loop back to Step 5.
- **Block** — name the blocker (regression risk, secret, Helix violation, missing test).

**Binding rules:**
1. No commit / push / publish before `Approve`.
2. **No Obsidian log entry before Codex has returned a verdict** (`Approve`, `Request changes`, or `Block` — all three are acceptable verdicts to write, but a missing verdict means the loop has not completed).
3. The verdict text is captured verbatim and included as the `Codex verdict` field in the Step 7 log entry.
4. On `Block`, the log entry is still written — it records the block and the next step is "address the block, then re-run /ai-workflow."

---

## Step 7 — Logging (Obsidian)

Use the `obsidian-log` skill. **Pre-condition: Step 6 has returned a Codex verdict.** If no verdict, halt and surface this as a workflow incompletion.

- Tool install → `kind: install`, target `06 - AI Setup/04 - Installation Log.md`.
- Council decision → `kind: decision`, target installation log or project journal. **Use the canonical template at `Templates/Decision Record.md`** — includes `Question`, `Options considered`, `Decision`, `Dissents`, `Reason`, `Next step`, `Files touched`, `Out of scope (binding)`.
- Project work → `kind: project`, target the project journal.
- Light operational note (no council) → the 3-field block in `Templates/Decision Record.md` § Operational note.

Every entry must include: what changed, why, files touched, follow-ups, **and the `Codex verdict` field** (verbatim from Step 6).

---

## Stop conditions (apply at every step)

Halt and surface the reason to the user immediately if any of these occur:

- A secret would have to be written, committed, or echoed.
- The change wants to cross a Helix workspace boundary (`[sol]` ↔ `[f2p]` ↔ `[meta]`) unprompted.
- GitNexus is needed but unavailable (continue only after explicit user OK).
- A global tool install is needed (`brew`, `npm i -g`, `pipx`, etc.) — ask before installing.
- Codex returns Block on review.
- `git status` shows unexpected state post-edit that doesn't match the plan.
- Destructive command would be required (`git reset --hard`, `rm -rf <tracked>`, force push, drop table, kill shared process).

---

## Output contract

When the workflow finishes, print:

1. Task type.
2. Council roles consulted.
3. Files changed (or created).
4. Tests run + results.
5. Codex verdict.
6. Obsidian entry path(s).
7. Next step.

---

## Orchestration & execution layers

`/ai-workflow` stays the single entry point. The tools below are *optional layers* it can call — they never replace the loop or the Codex gate.

| Layer | Tool | Role | Invoke when |
| --- | --- | --- | --- |
| Plan / review | **Codex** | Binding planner + reviewer | Always (Step 2 + Step 6) |
| Execute | **Claude Code** | Operator / coder / writer | Always (Step 5) |
| Code graph | **GitNexus** | Repo graph + blast radius | Step 3, before non-trivial edits |
| Gateway | **Hermes** (OpenClaw) | Local gateway — channels (iMessage; no WhatsApp channel exists), skills, cron, dashboard at `http://127.0.0.1:18789/` | Inbound-from-phone / scheduled local tasks |
| Swarm | **RuFlo** | Parallel multi-agent / swarm executor (`claude-flow` v3) | A task splits into many independent sub-tasks |
| Agent UI | **Octogent** | Visual dashboard — tentacles + terminals over agents | Watching / driving several agents at once |
| Debate | **LLM Council** | Multi-model debate + peer-review | High-stakes architecture calls (still ends at Codex) |
| Offline tier | **Local LLMs** (Ollama) | Fallback / offline / cheap workers — see routing note | No network, cost-sensitive, or bulk grunt work |
| Memory | **Obsidian** | Long-term memory + operating system | Step 4 + Step 7 |

**Rule:** orchestration layers are conveniences. The binding spine is always **Codex plans → Claude executes → Codex reviews → Obsidian logs**. A swarm run or a council debate is an *input* to Step 5/6, never a substitute for the gate.

Setup + per-tool commands: `06 - AI Setup/AI Council Operating Model.md` and the per-tool setup notes in Obsidian.

---

## Related

- Obsidian: `06 - AI Setup/05 - AI Council Workflow.md`
- Obsidian: `06 - AI Setup/06 - Slash Commands.md`
- Obsidian: `06 - AI Setup/AI Council Operating Model.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/council-routing.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-log.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/repo-analysis.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/tool-install-check.md`
