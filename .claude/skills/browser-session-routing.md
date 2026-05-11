---
name: browser-session-routing
description: Invoke the browser-session orchestration layer. Routes a task across logged-in browser sessions of ChatGPT, Gemini, Grok/X, and (optionally) Claude.ai instead of paid APIs. Defaults to manual paste mode. Upgrades to Playwright MCP semi-auto when stage 5b is installed; to Autobrowse full-auto when stage 5d lands.
---

# Skill: browser-session-routing

This skill is the **how-to** for the `browser-ai-routing` workflow. The workflow defines policy (when, why, what's logged). This skill defines mechanics (which file, which command, which fallback, what to print to the user).

---

## When to invoke

Invoke automatically when:

- The user has explicitly asked for browser-session orchestration (e.g., "ask Gemini Deep Research", "route this through ChatGPT and Grok").
- The task is council-eligible and the user has indicated no API access (Phase 4 default — manual fallback).
- A feature only the browser product exposes is needed (Deep Research, agent mode, multimodal upload, project memory).

Invoke after **asking once** when:

- The task is small enough to do in-thread, but cross-checking against another model would meaningfully reduce risk.

Do **not** invoke for:

- Trivial single-file edits, formatting, reversible local experiments.
- Anything inside a Helix workspace.
- Anything the user asked Claude to do silently (no chat-UI paste-back is possible without the user's attention).

---

## Prerequisites check

Before forming any packet:

1. **Memory lookup ready.** Confirm `mcp__obsidian-mind__search_memory` is callable. If not, fall back to grep over `~/AI-Brain/Obsidian-Vault/AI Setup/`.
2. **Helix in context?** Scan all referenced paths for Helix tokens. If any → halt.
3. **Secrets in context?** Regex-scan for `sk-[A-Za-z0-9]{20,}`, `xai-[A-Za-z0-9]{20,}`, `AIza[A-Za-z0-9_-]{30,}`, AWS access patterns. If any → halt and redact.
4. **Mode selection:**
   - If Playwright MCP is registered in `~/.claude.json` and a `profiles/<session>/` dir exists → semi-auto available.
   - Otherwise → **manual mode**.

State the chosen mode in one line before continuing.

---

## Invocation (manual mode — today's default)

For each routed session, print this exact block:

```
--- BEGIN SESSION: <Name> ---
{
  "session": "<Name>",
  "role": "<Prompter|Planner|Researcher|Critic|Operator>",
  "question": "<one sentence>",
  "context": "<bounded, Helix-stripped, secrets-stripped>",
  "instructions": "<role-specific prompt verbatim from AI Setup/03 - Agent Roles>",
  "expected_output": {
    "recommendation": "string",
    "top_risk": "string",
    "confidence": "low|medium|high",
    "dissents_with": "string|null",
    "sources": "<list — Gemini only, required>"
  }
}
--- END SESSION ---
```

Tell the user to paste each block into the matching logged-in chat UI:

| Session  | URL                          | Notes                                                |
| -------- | ---------------------------- | ---------------------------------------------------- |
| ChatGPT  | `https://chat.openai.com`    | Use the model the user prefers; default GPT-5.x.     |
| Gemini   | `https://gemini.google.com`  | Toggle **Deep Research** before send for research-type packets. |
| Grok / X | `https://x.com/i/grok`       | Ask Grok to cite recent X posts for social packets.  |
| Claude   | `https://claude.ai`          | Only if a second-Claude opinion is explicitly needed.|

User pastes replies back as:

```
--- BEGIN REPLY: <Name> ---
<reply text>
--- END REPLY ---
```

Never ask the user to paste cookies, tokens, or credentials into the chat. Sessions stay in the browser; this skill only sees the model's text output.

---

## Invocation (semi-auto mode — Playwright MCP, future)

Pre-conditions to flip into semi-auto:

1. `~/.claude.json` has an `mcpServers.playwright` entry (or equivalent) pointing at `npx @playwright/mcp@latest`.
2. `~/AI-Agent-Setup/tools/browser-orchestration/profiles/<session>/` exists for the target session.
3. Session-health check passes: load home page, look for "new chat" affordance.

Per session, the call sequence via MCP tools:

```
browser_navigate    →  <session home URL>
browser_snapshot    →  verify authenticated state (no "Sign in" CTA)
browser_click       →  "New chat" affordance
browser_type        →  the packet JSON (or, better, the role's instructions + question)
browser_click       →  send
browser_snapshot    →  read rendered reply (poll until streaming complete)
```

Return the reply text plus the page URL to the orchestrator.

**Detection rules:**
- "Verify you are human" / "Are you a robot" → halt, mark session `unavailable`.
- "You've sent too many messages" / "Rate limit" → halt, mark session `unavailable`, back off.
- "Sign in" affordance reappears mid-run → halt, ask user to re-log in.

Semi-auto runs **headed** by default. Headless against logged-in AI chats is detection bait — do not enable.

---

## Invocation (full-auto mode — Autobrowse, future)

Defer until [[11 - Future Automation Layers]] §Autobrowse is built. The contract is identical to semi-auto from the orchestrator's perspective; Autobrowse adds:

- TOS-aware throttling per session.
- Confirmation gate for any action step that isn't read+send-in-new-chat.
- Per-session daily/hourly caps.

---

## Input contract

```yaml
task: string                    # one sentence
task_type: enum                 # repo|research|content|university|gamedev|personal (never helix)
context_files: list[string]     # absolute paths, must not include Helix paths
context_text: string            # optional inline context (≤8KB recommended)
roster: list[string]            # default: chosen from routing table per task_type
mode: enum                      # auto|manual|semi-auto|full-auto
```

## Output contract

```yaml
mode: manual|semi-auto|full-auto
roster_status:
  ChatGPT: ok|unavailable
  Gemini:  ok|unavailable
  Grok:    ok|unavailable
  Claude:  ok|unavailable
positions:
  - session: ChatGPT
    role: Prompter
    recommendation: string
    top_risk: string
    confidence: low|medium|high
    dissents_with: string|null
    sources: list|null
decision: string
dissents: list[string]
reason: string
next_step: string
run_file: string                # absolute path
obsidian_note: string           # absolute path
```

---

## Logging contract

After every run:

- `~/AI-Agent-Setup/tools/ai-council/runs/<ISO-timestamp>.json` — machine record (gitignored).
- Obsidian via `obsidian-log`:
  - Setup-level → [[04 - Installation Log]]
  - Phase-level architecture → [[10 - Browser Session Orchestration Plan]] § Decisions
  - Project-level → relevant project journal

Every Obsidian entry must include `Mode:` and the run-file path. The run-file is the canonical machine record; the Obsidian entry is the canonical prose record.

---

## Boundaries

- Does **not** install Playwright MCP, Autobrowse, or any other dependency. Install is a separate, user-approved step.
- Does **not** drive Helix sessions. Helix work uses its own per-workspace setup.
- Does **not** ratify destructive in-browser actions (delete chat, change settings, send DM to others). Stop at the gate; ask the user.
- Does **not** persist cookies or tokens outside the per-session profile dir.
- Does **not** run headless against logged-in AI chats. Headed only.

---

## Related

- Workflow: `~/AI-Agent-Setup/.claude/workflows/browser-ai-routing.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/council-routing.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/ai-council-runtime.md` — API-side equivalent, same contract.
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-memory-lookup.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-log.md`
- Plan: [[10 - Browser Session Orchestration Plan]]
- Plan: [[11 - Future Automation Layers]]
