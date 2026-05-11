---
name: ai-workflow
trigger: /ai-workflow
description: Reusable end-to-end workflow. Classify a task, route it through the AI Council, run repo pre-flight, execute, review, log to Obsidian.
---

# Workflow: /ai-workflow

The canonical loop for any non-trivial task. Claude Code runs this; the other council members are consulted as roles, not separate processes.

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
4. Target Obsidian destination (defaults to the relevant project journal or `AI Setup/04 - Installation Log.md`).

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

- `AI Setup/` for active rules and roadmap state.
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

## Step 6 — Review (Codex)

Codex reads the **full diff or output**, not just the last hunk, and returns one of:

- **Approve** — proceed to log + (if applicable) commit.
- **Request changes** — specifics. Loop back to Step 5.
- **Block** — name the blocker (regression risk, secret, Helix violation, missing test).

No commit / push / publish before Approve.

---

## Step 7 — Logging (Obsidian)

Use the `obsidian-log` skill:

- Tool install → `kind: install`, target `AI Setup/04 - Installation Log.md`.
- Council decision → `kind: decision`, target installation log or project journal.
- Project work → `kind: project`, target the project journal.

Entry must include: what changed, why, files touched, follow-ups.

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

## Related

- Obsidian: `AI Setup/05 - AI Council Workflow.md`
- Obsidian: `AI Setup/06 - Slash Commands.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/council-routing.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-log.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/repo-analysis.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/tool-install-check.md`
