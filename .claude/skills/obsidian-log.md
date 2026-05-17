---
name: obsidian-log
description: Append a structured entry to the Obsidian vault. Use after installs, decisions, or major project work. Routes to AI Setup/04 - Installation Log.md or a project journal.
---

# Skill: obsidian-log

Write a single, well-structured log entry into the Obsidian vault.

## When to invoke

- After installing or configuring a tool
- After an AI Council decision
- After major project work that future sessions need to know about

## Inputs

- `kind`: `install` | `decision` | `project`
- `title`: one-line summary
- `body`: structured fields per the template below
- `target` (optional): path inside the vault if it's a project journal; otherwise defaults to the installation log.

## Vault path

`/Users/parthsingh/AI-Brain/Obsidian-Vault/`

## Default targets

| kind     | default target file                                        |
| -------- | ---------------------------------------------------------- |
| install  | `AI Setup/04 - Installation Log.md`                        |
| decision | `AI Setup/04 - Installation Log.md` (or project journal)   |
| project  | `04 - Project Helix/<project>/Journal.md` (or as given)    |

## Templates

For decision-kind entries, prefer the canonical template at `AI Setup/Templates/Decision Record.md` in the vault — it adds `Files touched` and `Out of scope (binding)` fields that the inline `decision` block below omits. The inline block is the minimum; the Templates file is the recommended shape.

**install**
```markdown
### YYYY-MM-DD — <title>
- **Tool added:**
- **Commands run:**
- **Config files changed:**
- **Problems:**
- **Fixes:**
- **Next step:**
```

**decision**
```markdown
### YYYY-MM-DD — <title>
- **Question:**
- **Options considered:**
- **Decision:**
- **Dissents:**
- **Reason:**
- **Next step:**
```

**project**
```markdown
### YYYY-MM-DD — <title>
- **What changed:**
- **Why:**
- **Files touched:**
- **Risk:**
- **Follow-ups:**
```

## Rules

- Insert at the **top** of the "## Entries" section, not the bottom.
- Use **absolute dates** (`YYYY-MM-DD`). Convert any relative dates from the request.
- **No secrets.** Strip keys, tokens, customer data.
- Append, never rewrite. To correct, add a new dated entry referencing the old one.

## Output

Print the path written and the new entry verbatim.
