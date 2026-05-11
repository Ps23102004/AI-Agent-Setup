---
name: autobrowse
description: Invoke the Autobrowse Layer B v0 workflow (Phase 6c scaffold, no install yet). Reads a target page via Webclaw, classifies a single proposed web action against a rule table, surfaces a binding approval gate, executes AT MOST ONE Playwright MCP action on `approve`, captures before/after evidence, writes one trace, STOPS. Never logs in. Never solves CAPTCHAs. Never submits forms. Never autonomously chains actions. Refuses Helix surfaces, AI-chat surfaces, payment/auth flows, secret-bearing inputs. Falls back to manual paste at any approval gate.
---

# Skill: autobrowse (Layer B v0)

Mechanics for the `/autobrowse-layer-b` workflow. The workflow defines policy (when/what/how-it-logs). This skill defines the *mechanics* — which Playwright MCP tool, which approval keyword, which fallback.

For the authoritative plan, see [[18 - Autobrowse Layer B Plan]] in the vault. Sandbox docs at `~/AI-Agent-Setup/tools/autobrowse/`.

**Status (2026-05-11):** scaffold only. No code. No install. Do not attempt to invoke `/autobrowse-layer-b` for real actions yet — the workflow will refuse at the pre-requisite check until v0.1 is authorized and built.

---

## Safe-use rules (binding)

These rules carry over from Webclaw, Mode B v1, and [[10 - Browser Session Orchestration Plan]]:

1. **Headed only.** No headless Chromium against logged-in surfaces.
2. **One action per invocation.** v0 has no chaining. To do "click, then type," invoke twice.
3. **One profile per session.** Profile dirs live under `~/AI-Agent-Setup/tools/browser-orchestration/profiles/<session>/`. Never share, never copy into vault or any run folder.
4. **Webclaw read happens first.** Autobrowse cannot act on a page it hasn't structurally read first. The Webclaw artifact is the "before" half of the trace.
5. **Approval keyword is binding.** No default. No timeout-auto-approve. No "I'll proceed if you don't reply."
6. **Refusals get traced.** Every pre-flight refusal writes a JSON; refusal traces are the most important observability signal during v0.
7. **No login automation.** v0 never logs in. If `auth_required` fires, the operator logs in manually in the visible Chromium window.
8. **No CAPTCHA solving.** Detect → refuse → never bypass.
9. **No screenshots of credentials.** If a screenshot would capture a password / OTP / payment field, redact via clip or refuse.
10. **Manual fallback is first-class.** The `manual` keyword at the approval gate is a legitimate, non-degraded outcome.

---

## Forbidden actions (binding — see `risk-policy.md`)

The dispatcher refuses these BEFORE the approval gate runs. There is no operator override in v0; to allow a refused action, edit `risk-policy.md` and commit.

- Form submit (`type=submit`, click on Save/Send/Confirm/Submit/Pay/Buy/Delete/Remove/Block/Unfollow/Logout buttons).
- Type into `input[type=password]`, payment fields (`[autocomplete*=cc-]`, `[name*=card]`), OTP fields (`[name*=otp]`, `[autocomplete*=one-time-code]`).
- Any action on AI-chat surfaces (`chatgpt.com`, `chat.openai.com`, `gemini.google.com`, `grok.com`, `claude.ai`, `x.com/i/grok`) — those belong to Mode B v1.
- Any Helix-related URL or token in intent / url / value.
- Any URL whose path contains secret-shaped substrings.
- Payment processor or auth provider URLs (`stripe.com`, `paypal.com/checkout`, `accounts.google.com/signin`, etc.).
- File uploads, downloads, drag-and-drop.
- Iframe-nested CAPTCHA solve attempts.
- Multi-step chained actions in a single invocation.
- Headless mode.

---

## Approval-language template (verbatim at the gate)

The skill prints exactly this shape — no shorter, no longer:

```
Autobrowse v0 — single-action approval required

Intent:       <intent>
URL:          <url>
Action:       <click | type | select | navigate | screenshot>
Target:       <selector or accessible-name>
Value:        <text or null>
Risk level:   <low | medium>
Rules fired:  <comma-separated rule IDs>

Page context (first 60 chars of Webclaw before-read):
"<first 60 chars>"

Keywords:
  approve   — execute this single action and capture after-snapshot
  edit      — re-stage with a different target/value/action
  manual    — print plan + snapshot, you do it yourself in the headed window
  abort     — halt, save state, no action taken
```

Skim-resistance is a feature. The risk level + rules fired + 60-char context make it harder for the operator to type `approve` reflexively.

---

## Using Playwright MCP safely

The skill maps action types to MCP tools 1-to-1. **No tool is called twice in one invocation.**

| Action | MCP tool | Required arguments | Forbidden arguments |
| --- | --- | --- | --- |
| `click` | `mcp__playwright__browser_click` | `target`, `element` (human-readable description) | `modifiers` containing Ctrl/Cmd that could open new tab — disallow in v0; `button: right` — disallow |
| `type` | `mcp__playwright__browser_type` | `target`, `text`, `element` | `submit: true` — **never** allowed in v0 (would press Enter and trigger form submit) |
| `select` | `mcp__playwright__browser_select_option` | `target`, `values` (always single-element array in v0) | `values.length > 1` — disallow |
| `navigate` | `mcp__playwright__browser_navigate` | `url` | n/a |
| `screenshot` | `mcp__playwright__browser_take_screenshot` | `type` (png recommended) | `fullPage: true` when the page might contain credentials — disallow if pre-action snapshot detected sensitive fields |

**Snapshot discipline:**
- Always `browser_snapshot` BEFORE the action call, to verify the target still resolves and to capture the `before` evidence.
- Always `browser_snapshot` AFTER the action call (within the 5s settle window OR after the 30s hard cap), to capture `after`.

**Refs are scoped to one snapshot.** Never reuse a `[ref=eXX]` ID across snapshots. The Mode B v1 dispatcher learned this the hard way; Autobrowse inherits the rule.

---

## Failure-mode hooks

The skill maps each failure to a specific recovery, per `failure-modes.md`:

| Failure | Skill action | Trace `failure_mode` |
| --- | --- | --- |
| Helix / secret in input | Redact + refuse + halt | `helix_token` / `secret_pattern` |
| URL on forbidden surface | Refuse + halt; never call Webclaw | `refused_forbidden_surface` |
| Forbidden action target | Refuse + halt | `refused_high_risk` |
| Webclaw says auth_required | Refuse + halt; print "log in manually" | `auth_required` |
| Webclaw says captcha | Refuse + halt; print "solve manually" | `captcha` |
| Selector doesn't resolve at execute | One retry on alt name; if still fails, halt without mutating page | `selector_drift` |
| After-snapshot doesn't show expected value (type/select) | Halt with `staging_failed` | `staging_failed` |
| Network error during execute | Halt; no auto-retry in v0 | `network` |

Every failure writes a trace. Refusal traces have `executed: false` and `evidence.{before,after}_text_first_400 = null`.

---

## How to fall back to manual mode

`manual` is a first-class keyword at the approval gate. It's not a failure — it's an outcome.

Manual-fallback procedure:

1. User types `manual` at the gate.
2. Skill writes trace with `approval_state: manual`, `executed: false`, `failure_mode: ok`.
3. Skill prints:
   ```
   Manual fallback — Autobrowse will not execute.
     Action plan: <action> on <target> at <url> (value: <value>)
     Before snapshot: <path>
   Perform this action manually in the headed Chromium window.
   Type `done` when complete.
   ```
4. User performs the action in the visible browser window.
5. User types `done`.
6. Skill exits. **No further trace is written** — Autobrowse did not perform the action, so it has no after-evidence to record.

If the user wants the resulting state captured into Autobrowse's trace history, they re-invoke `/autobrowse-layer-b` with `action: screenshot` and the same URL. That produces a fresh `before`/`after` capture pair.

---

## Coordination with Mode B v1

Both Autobrowse and Mode B v1 use Playwright MCP and may share profile dirs under `~/AI-Agent-Setup/tools/browser-orchestration/profiles/`. Coordination rules:

- **Mode B has priority.** If a `/council-auto-dispatch` run is active, Autobrowse defers (cooperative check at pre-requisite step 3).
- **No simultaneous tabs on the same profile.** Autobrowse opens a fresh tab; Mode B works in its own tab; both check `browser_tabs list` before claiming a tab.
- **No cross-contamination.** Autobrowse never types into a chat input. Mode B never clicks a Send button outside of a chat surface. The URL allowlist in `risk-policy.md` enforces this for Autobrowse; the `/council-auto-dispatch` skill enforces it for Mode B.

---

## Boundaries (binding)

- Does NOT install Playwright MCP, Autobrowse code, or any dependency.
- Does NOT log in to any session.
- Does NOT solve CAPTCHAs.
- Does NOT modify any session's settings.
- Does NOT chain actions.
- Does NOT auto-retry execute-step failures (one retry only for `selector_drift`).
- Does NOT run in headless mode.
- Does NOT touch Helix.
- Does NOT touch AI-chat surfaces.
- Does NOT carry secrets in trace text.

---

## Related

- Workflow: `~/AI-Agent-Setup/.claude/workflows/autobrowse-layer-b.md`.
- Sandbox: `~/AI-Agent-Setup/tools/autobrowse/` — README, action-contract.md, risk-policy.md, trace-schema.md, runbook.md, failure-modes.md.
- Skill: `~/AI-Agent-Setup/.claude/skills/webclaw.md` — read substrate Autobrowse depends on.
- Skill: `~/AI-Agent-Setup/.claude/skills/council-auto-dispatch.md` — Mode B v1, sibling skill.
- Skill: `~/AI-Agent-Setup/.claude/skills/browser-session-routing.md` — underlying transport mechanics.
- Plan: [[18 - Autobrowse Layer B Plan]] (in vault) — authoritative.
- Log: [[04 - Installation Log]] § Phase 6c (scaffold landing entry).
