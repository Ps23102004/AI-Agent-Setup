---
description: Show a fast health snapshot of the AI Operating System
---

Show the **AI-OS status snapshot**.

## Steps
1. Run `ai-status`.
2. Summarize for the user in a few lines:
   - what is healthy
   - anything WARN/FAIL and why it matters
   - the repo's uncommitted-change count
3. If something is down, name the one next action that matters most (e.g. run
   `/test-ai-os` for detail, or restart a service via `/openclaw`).

Keep it short — this is a glance, not an audit. For the deep check use
`/test-ai-os`.
