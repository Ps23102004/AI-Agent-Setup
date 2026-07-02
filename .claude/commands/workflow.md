---
description: Show the AI-OS workflow menu and route to the right command
---

Show the **AI Operating System workflow menu**.

Use the `AskUserQuestion` tool to let the user pick what they want to do, then
run the matching slash command / workflow. Offer these options:

- **Full workflow** — `/ai-workflow` — the canonical end-to-end loop (classify → route → pre-flight → execute → Codex review → log)
- **Status & health** — `/status` (snapshot) or `/test-ai-os` (full validation)
- **Helix task** — `/helix` — plan/execute/review a Project Helix task
- **Project work** — `/project` — onboard into a repo
- **Coding task** — `/code` — GitNexus-first coding workflow
- **Debug** — investigate a failure (see `prompts/debug-workflow.md`)
- **AI Council** — `/ai-council` — multi-role deliberation on a decision
- **Research** — `/research` — researcher-led investigation
- **Knowledge ingest** — `/ingest` — curate a source into Obsidian
- **Local LLM** — `/local-llm` — route a task to a local model
- **Hermes** — `/hermes` — local gateway control (OpenClaw)

After the user picks, either invoke that command directly or carry out its
workflow. If they already described a task, classify it and recommend the best
fit instead of asking.
