---
description: Onboard into a project repo — rules, git state, repo graph, summary
argument-hint: [path, default = current dir]
---

Onboard into the project at: $ARGUMENTS  (default: current directory)

## Steps
1. **Summary** — run `ai-project $ARGUMENTS` for git state + which rule files exist.
2. **Rules** — read `CLAUDE.md` and `AGENTS.md` if present. These override
   defaults. Read `README.md` for intent.
3. **Graph** — if not yet indexed, run `gitnexus-start $ARGUMENTS`, then use
   `gitnexus query`/`context` to map the architecture.
4. **State** — `git status` and `git log -5` to record the starting point.
5. **Report** — give the user a tight briefing:
   - what the project is and its current state
   - key entry points and architecture
   - uncommitted work / branch
   - project-specific rules that change how you'd work
   - a suggested first action

Read-only pass — do not modify anything. The detailed contract is in
`prompts/project-onboarding.md`.
