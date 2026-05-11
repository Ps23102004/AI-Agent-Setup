# council-dispatcher *(Phase 6a.2 — Mode B prototype)*

Local sandbox for the **Mode B assisted Council Auto-Dispatch** prototype. Drives the three browser AI sessions (ChatGPT, Gemini, Grok) via Playwright MCP while requiring human approval at five binding checkpoints from [[16 - Council Auto-Dispatch Layer]] (in the Obsidian vault).

**Status:** prototype scaffold. No code yet — the workflow + skill in `~/AI-Agent-Setup/.claude/` orchestrate dispatch through existing Playwright MCP tools. This sandbox holds the documentation, the per-test run artifacts, and a future Python helper if v1 needs one.

**Constraints (binding, do not weaken):**

- **Mode B only.** Claude opens tabs, types prompts into chat inputs, captures replies — but **never clicks `Send` without explicit human approval**.
- No APIs, no API keys, no paid provider integrations, no per-token billing.
- No Helix exposure. Helix tokens in any packet → halt.
- No destructive in-browser actions: no chat deletion, no settings changes, no DMs, no account-state mutations.
- No hidden background automation. Every Playwright action is logged to the active run folder.
- Headed Chromium only. Headless against logged-in AI chats is detection bait and out of scope.
- The manual paste fallback from [[12 - Shared Council Room Protocol]] remains first-class — any session that fails Mode B drops to manual paste for that session.

---

## What's in this directory

```
~/AI-Agent-Setup/tools/council-dispatcher/
├── README.md             ← this file
├── mode-b-flow.md        ← the per-turn dispatch flow with the 5 checkpoints
├── browser-state.md      ← session-health detection + profile-dir contract
├── selectors.md          ← per-agent accessibility-tree affordances + brittleness notes
├── failure-modes.md      ← the 9-flag failure table + per-flag moderator action
└── test-runs/            ← per-test artifacts (gitignored later; today lives in the global vault repo IF inside the vault, NOT inside the vault here)
```

This sandbox is **outside the Obsidian vault** (under `~/AI-Agent-Setup/tools/`). Its contents are not versioned by the vault repo created in Phase 6a.1. They may be versioned by a tool-side repo in the future; for v0, the test-runs are local-only.

---

## How dispatch works (one-paragraph)

The moderator (Claude Code, Tier 4) loads each council member's per-agent packet from `~/AI-Agent-Setup/tools/ai-council/runs/<run-id>/`. For ChatGPT, Gemini, Grok (Tier 2 + 3), the dispatcher opens a new chat via Playwright MCP, types the packet into the chat input, and **stops at checkpoint B** to surface to the user before clicking send. After approval, the dispatcher clicks send, polls for stream completion, snapshots the rendered reply, normalizes to markdown, and **stops at checkpoint C** for review. For Codex (Tier 1), dispatch stays manual — there's no browser surface to drive.

Full mechanics: see `mode-b-flow.md` and the workflow at `~/AI-Agent-Setup/.claude/workflows/council-auto-dispatch.md`.

---

## Five binding checkpoints

| # | When | Default keyword | What `abort` does |
| --- | --- | --- | --- |
| **A** | Before any browser session is opened | `go` proceeds to session-health check | Halt the turn |
| **B** | After session-health check, **before first `Send` click** | `go` proceeds to dispatch | Halt; user may finish manually |
| **C** | After each agent's reply lands, **before saving** | `go` saves to run folder | `edit <agent>` lets user paste replacement |
| **D** | After all browser sessions complete, before Codex dispatch | `go` prints Codex paste-block | Halt; user finishes turn manually |
| **E** | After Codex reply, before advancing to next turn | `go` advances | Halt; resume later |

The five checkpoints are **not negotiable in v0**. Plan-16's checkpoint rule requires a fresh `/shared-council-room` council before any of them can be removed.

---

## When NOT to use this dispatcher

- For any task the user has not actively approved via the council-room workflow.
- For Helix-related work (Helix has its own per-workspace setup).
- For "let me just send a quick message" — that's a regular chat, not a council dispatch.
- When any session shows a CAPTCHA, anti-bot challenge, or sign-in form (see `failure-modes.md`).
- When the user is not actively at the keyboard to approve checkpoints A–E.

---

## Related

- Plan: [[16 - Council Auto-Dispatch Layer]] (in vault) — the full Phase 6a.2 plan.
- Plan: [[17 - Obsidian Vault Git Plan]] — the rollback substrate this prototype depends on.
- Workflow: `~/AI-Agent-Setup/.claude/workflows/council-auto-dispatch.md`.
- Skill: `~/AI-Agent-Setup/.claude/skills/council-auto-dispatch.md`.
- Skill: `~/AI-Agent-Setup/.claude/skills/shared-council-routing.md` — the protocol layer this dispatcher rides on.
- Skill: `~/AI-Agent-Setup/.claude/skills/browser-session-routing.md` — transport mechanics.
- Log: [[04 - Installation Log]] (in vault) — Phase 6a.2 entry.
