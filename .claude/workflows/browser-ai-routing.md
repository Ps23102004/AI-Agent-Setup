---
name: browser-ai-routing
trigger: /browser-ai-routing
description: Browser-session orchestration for the AI Council. Routes a task across logged-in browser sessions of ChatGPT, Gemini, Grok/X, and (optionally) Claude.ai instead of via paid APIs. Defaults to manual paste mode; upgrades to Playwright MCP semi-auto and Autobrowse full-auto as they are installed. Claude Code remains master orchestrator.
---

# Workflow: /browser-ai-routing

The **session-bound** counterpart to `/ai-council-runtime`. Same contract (per-role packets in, per-role replies out, decision record logged), different transport — logged-in browser sessions instead of API calls.

This workflow runs in addition to, not instead of, the manual fallback in [[09 - AI Council Runtime Plan]]. The manual fallback stays the default.

---

## Trigger

`/browser-ai-routing <one-sentence task>`

Implicit invocation: any council-eligible task where the user has indicated browser-session orchestration is the preferred mode (e.g., to avoid API cost, or to use a subscription feature like Gemini Deep Research that the API doesn't expose).

Skip in favor of `/ai-workflow` (in-thread) for: trivial single-file edits, formatting, reversible local experiments.

---

## Mandatory rule sequence (every run)

Run these seven steps in order. Each step has a halt condition; do not silently skip.

### 1. Query Obsidian memory

Before forming any packet:

- `mcp__obsidian-mind__search_memory` with the task topic (hybrid mode, limit 5).
- Quote any hit relevant to the task back to the user in one block.
- If a prior decision answers the question, stop and surface it — no need to re-run the council.

### 2. Classify task

Use `skills/council-routing.md`. Pick exactly one type:
`repo | research | content | university | gamedev | helix | personal`.

**Halt if `helix`.** Helix tasks are never browser-orchestrated from this global setup. Route the user to the matching Helix workspace.

### 3. Decide which AI/session handles which part

Apply the routing default for the task type ([[03 - Agent Roles]]), then prune by **session availability** (see Step 5 health checks).

| Type        | Default browser-session routing                                                |
| ----------- | ------------------------------------------------------------------------------ |
| `repo`      | ChatGPT (brief) → Codex (plan, via ChatGPT Codex mode) → Gemini (docs) → Grok (edges) → Claude (exec) → Codex (review) → log |
| `research`  | ChatGPT (brief) → Gemini (deep research) → Grok (social) → ChatGPT (synth) → Claude (log) |
| `content`   | ChatGPT (brief) → Gemini (refs) → Grok (critique) → Claude (store) → Codex (review) |
| `university`| Gemini (sources) → ChatGPT (rewrite) → Claude (store)                          |
| `gamedev`   | ChatGPT (plan) → Gemini (examples) → Claude (exec) → ChatGPT (review)          |
| `personal`  | ChatGPT (phrasing) → Claude (confirm-then-act) → Claude (log)                  |

Codex is invoked through the same ChatGPT session in Codex mode unless a separate Codex surface is available.

### 4. Prepare prompts for each AI

One JSON packet per routed session. Use the role definitions from [[03 - Agent Roles]] verbatim — do not paraphrase. Each packet must include:

```json
{
  "session": "ChatGPT|Gemini|Grok|Claude",
  "role": "Prompter|Planner|Researcher|Critic|Operator",
  "question": "<one sentence>",
  "context": "<bounded; Helix-stripped; secrets-stripped>",
  "instructions": "<role-specific prompt>",
  "expected_output": {
    "recommendation": "string",
    "top_risk": "string",
    "confidence": "low|medium|high",
    "dissents_with": "string|null",
    "sources": "list (Gemini only, required)"
  }
}
```

**Pre-flight on every packet:** scan for Helix paths (`Helix`, `[sol]`, `[f2p]`, `[meta]`), API-key patterns (`sk-…`, `xai-…`, `AIza…`), and absolute filesystem paths outside `~/AI-Agent-Setup/` or the non-Helix project root. Halt on any hit.

### 5. Collect outputs

Mode is chosen automatically:

1. **Manual mode (default today):**
   - Claude prints each packet as `--- BEGIN SESSION: <Name> ---` / `--- END SESSION ---`.
   - User pastes each into the matching logged-in chat UI.
   - User pastes replies back as `--- BEGIN REPLY: <Name> ---` / `--- END REPLY ---`.
2. **Semi-auto mode (Playwright MCP, future stage 5b):**
   - Session-health check first: load the chat home page, look for the "new chat" affordance. If unauthenticated → halt and ask user to re-log in the persistent profile.
   - `browser_navigate` → `browser_type` (prompt) → `browser_click` (send) → `browser_snapshot` (read reply).
   - Detect CAPTCHA / rate-limit UI strings as `unavailable` for the session and halt the run.
3. **Full-auto mode (Autobrowse, future stage 5d):**
   - Autobrowse handles the same flow with TOS-aware throttling and the confirmation gate for action steps.

Mark missing replies `unavailable` rather than skipping silently. If two or more sessions return `unavailable` on a mandatory-trigger decision, the run is **provisional** per [[09 - AI Council Runtime Plan]].

### 6. Synthesize results

Claude (chair) does **not** smooth over disagreement:

1. Quote divergent recommendations directly.
2. Name dissents by session.
3. Choose one option.
4. Note any condition that should trigger a re-run.

If Gemini's reply lacks `sources`, treat as degraded and re-prompt once (manual mode: tell the user; semi-auto: retry the same packet with an explicit "include sources" suffix).

### 7. Log back to Obsidian

Same dual-write contract as `/ai-council-runtime`:

- Machine record → `~/AI-Agent-Setup/tools/ai-council/runs/<ISO-timestamp>.json` (gitignored).
- Prose record via `obsidian-log` skill (`kind: decision`):
  - Setup-level → [[04 - Installation Log]]
  - Phase-level architecture → [[10 - Browser Session Orchestration Plan]] (Decisions section)
  - Project-level → relevant project journal

Each Obsidian entry must include `Mode: manual | semi-auto | full-auto`, the roster status, and the run-file path.

---

## Pre-flight safety (every run, before Step 1)

1. **Helix check.** Halt if the task or context references Helix workspaces.
2. **Secret check.** Halt if any context bundle contains API-key patterns.
3. **Session sanity.** For semi/full-auto, confirm persistent profile directories exist and are non-empty for each routed session.
4. **Browser/OS health.** For semi/full-auto, confirm the local Chrome/Chromium is current (not behind a forced-update prompt) and that no anti-bot interstitial is on the home page of the first routed session.

If any check fails, fall back to manual mode for the affected session — never bypass.

---

## Stop conditions

Halt the workflow and surface the reason if any of these occur during a run:

- CAPTCHA or anti-bot interstitial on any session.
- Session reports rate-limit / "too many messages" UI strings.
- Session-health check shows the session is unauthenticated.
- A packet would have to include Helix content.
- A packet or reply would have to include a secret.
- Browser update / forced restart dialog blocks the page.
- Any reply suggests a destructive action (delete chat, change account settings, send DM to another user, force-push, drop table, etc.) without explicit confirmation.

---

## Output contract

When the workflow finishes, print exactly:

1. Mode used (`manual` / `semi-auto` / `full-auto`).
2. Roster + availability per session.
3. Decision (one sentence).
4. Top dissent (one sentence) or "none".
5. Run file path.
6. Obsidian note path.
7. Next step.

---

## Related

- Workflow: `~/AI-Agent-Setup/.claude/workflows/ai-workflow.md` — in-thread loop.
- Workflow: `~/AI-Agent-Setup/.claude/workflows/ai-council-runtime.md` — API-side runtime; same contract.
- Skill: `~/AI-Agent-Setup/.claude/skills/browser-session-routing.md` — invocation mechanics.
- Skill: `~/AI-Agent-Setup/.claude/skills/council-routing.md` — task-type routing.
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-log.md` — log-to-vault.
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-memory-lookup.md` — Step 1 memory query.
- Plan: [[10 - Browser Session Orchestration Plan]]
- Plan: [[11 - Future Automation Layers]]
