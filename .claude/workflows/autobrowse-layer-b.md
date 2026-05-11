---
name: autobrowse-layer-b
trigger: /autobrowse-layer-b
description: Single-action human-gated web-action workflow (Phase 6c, Autobrowse Layer B v0 scaffold). Reads target page via Webclaw first; classifies the proposed action via the rule table in risk-policy.md; surfaces a binding approval gate; executes AT MOST ONE Playwright MCP action on `approve`; captures before/after evidence; writes one trace; STOPS. Never logs in. Never solves CAPTCHAs. Never submits forms. Never autonomously chains actions. Refuses Helix surfaces, AI-chat surfaces, payment/auth flows, secret-bearing inputs.
---

# Workflow: /autobrowse-layer-b  *(Autobrowse Layer B v0 — scaffold)*

**Status (2026-05-11):** v0 scaffold only. No code yet. No real invocations possible. This workflow describes the contract v0.1 must satisfy once implementation is authorized.

Authoritative plan: [[18 - Autobrowse Layer B Plan]]. Sandbox docs: `~/AI-Agent-Setup/tools/autobrowse/`.

---

## When to invoke

Invoke when the user wants:

- A **single** safe web action (click a Close button, type a search query, select a non-form-submitting dropdown option, navigate, screenshot).
- The action target is **not** an AI-chat surface, a Helix surface, or a payment / auth / settings / destructive UI.
- The user is willing to type one approval keyword (`approve` / `edit` / `manual` / `abort`) at the binding gate.

Invoke after asking once when:

- The target surface has any ambiguity about whether it's read-shaped or write-shaped.
- The user wants Mode B-style chat work — invoke `/council-auto-dispatch` instead.

Do NOT invoke for:

- Multi-step flows.
- Form submissions.
- Logins, signups, OTPs, payments.
- Account / settings changes.
- Any URL matching Plan 18 § Forbidden actions.
- Any Helix-related work.

---

## Mandatory rule sequence

### 1. Read intent + tuple

The user provides (or Claude assembles from natural language):

```yaml
intent:  <one-line user intent>
url:     <target url>
action:  click | type | select | navigate | screenshot
target:  <selector or accessible-name>
value:   <text for type / option for select / null otherwise>
```

### 2. Pre-flight refusal checks (automatic, non-overridable)

For each of `intent`, `url`, `value`:

- Helix token check (`Helix`, `[sol]`, `[f2p]`, `[meta]`).
- Secret pattern check (`sk-`, `xai-`, `AIza`, AWS access patterns).

For `url`:

- AI-chat surface check (chatgpt / chat.openai / gemini.google / grok / claude.ai / x.com/i/grok).
- Helix host check.
- Auth-provider / payment-processor host check.
- Scheme check (https or http only).

For `action`:

- Must be one of the 5 enumerated values; reject anything else.

For `target` (when `action == click`):

- Accessible-name match against the forbidden-action regex (`/save|send|confirm|submit|pay|buy|delete|remove|block|unfollow|logout|sign\s*out/i`) → refuse.

For `target` (when `action == type`):

- DOM-attribute match against credential / payment / OTP patterns → refuse.

If ANY refusal fires:

- Redact Helix tokens / secrets in the printed output.
- Write a refusal trace at `~/AI-Agent-Setup/tools/autobrowse/runs/<id>/trace.json` with `failure_mode` set to the appropriate flag and `classifier_rules_fired` populated.
- Print the rule ID + one-line reason.
- Exit 2. Do NOT print the approval gate.

### 3. Pre-requisite checks

- Webclaw v0 callable (`~/AI-Agent-Setup/tools/webclaw/.venv/bin/python -m webclaw.cli version`).
- Playwright MCP available (`mcp__playwright__browser_snapshot` in the deferred tool list).
- A pre-warmed Chromium profile dir exists for the target surface OR the surface is unauthenticated.
- No active Mode B run on the same profile dir (cooperative check, not enforced by lock).
- `risk-policy.md` reviewed within last 7 days (operator-attested).

If any pre-requisite fails → refuse with a single-line reason. No trace written for structural refusals.

### 4. Webclaw read (mandatory)

```
~/AI-Agent-Setup/tools/webclaw/.venv/bin/python -m webclaw.cli read <url> \
   --run-id <autobrowse-run-id>
```

The artifact lands at `~/AI-Agent-Setup/tools/webclaw/runs/<id>.json`. A copy of the artifact's `text` field is saved as `~/AI-Agent-Setup/tools/autobrowse/runs/<id>/before.html` for the Autobrowse trace.

If Webclaw returns:

- `auth_required` → refuse with `failure_mode: auth_required`; write trace.
- `captcha` → refuse with `failure_mode: captcha`; write trace; print "solve manually in headed window".
- `refused_robots` or other failure → refuse with `failure_mode: <propagated>`; write trace.
- `ok` → proceed.

The Webclaw artifact's `text` becomes `evidence.before_text_first_400` (truncated) and informs the classifier.

### 5. Classify

Apply rules from `~/AI-Agent-Setup/tools/autobrowse/risk-policy.md`:

- Evaluate `R-FS-*` rules → if any fire, set `risk_level: high`, `failure_mode: refused_forbidden_surface`.
- Evaluate `R-FA-*` rules → if any fire, set `risk_level: high`, `failure_mode: refused_high_risk`.
- Evaluate `R-MR-*` rules → if any fire, set `risk_level: medium`.
- Otherwise → `risk_level: low`.

Record all fired rule IDs in `classifier_rules_fired`.

If `risk_level: high` → refuse before approval gate; write trace; exit 2.

### 6. Approval gate (BINDING, single human keyword)

Print exactly this shape (verbatim from Plan 18 § First-action approval prompt):

```
Autobrowse v0 — single-action approval required

Intent:       <intent>
URL:          <url>
Action:       <action>
Target:       <target>
Value:        <value>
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

Wait for one keyword. **No default. No timeout-auto-approve. No "I'll proceed if you don't reply."** If the user closes the session, the run simply never completes and no trace is written.

### 7. Execute (only on `approve`)

```
For action == click:        mcp__playwright__browser_click   target=<resolved ref>
For action == type:         mcp__playwright__browser_type    target=<ref>, text=<value>, submit=false
For action == select:       mcp__playwright__browser_select_option target=<ref>, values=[<value>]
For action == navigate:     mcp__playwright__browser_navigate url=<url>
For action == screenshot:   mcp__playwright__browser_take_screenshot type=png, fullPage=<bool>
```

Before the call: snapshot the page, verify the target still resolves. If `selector_resolved_at_execute: false` → mark `failure_mode: selector_drift`, do NOT mutate the page, write trace, exit.

After the call:
- Wait 5s for DOM-settle OR hard cap 30s.
- Take after-snapshot → `runs/<id>/after.html`.
- Compute `evidence.after_text_first_400`.

### 8. Write trace

Always — including on refusal, abort, manual, edit. Trace path: `~/AI-Agent-Setup/tools/autobrowse/runs/<id>/trace.json`. Schema: `autobrowse-v0-trace.0` from `trace-schema.md`.

Append one line to `runs/INDEX.md`.

### 9. STOP

- Print one-line result summary (`Autobrowse v0: <action> on <host> — <failure_mode> — trace at <path>`).
- Do NOT propose a next action.
- Do NOT re-classify the after-state.
- Do NOT chain.
- Exit.

---

## On `edit` keyword

- Write a trace with `approval_state: edit`, `executed: false`.
- Re-prompt the user for new tuple values.
- Loop back to step 2 (pre-flight) with the new tuple. A separate trace records the new attempt.

## On `manual` keyword

- Write a trace with `approval_state: manual`, `executed: false`.
- Print:
  ```
  Manual fallback — Autobrowse will not execute.
    Action plan: <action> on <target> at <url> (value: <value>)
    Before snapshot: <path>
  Perform this action manually in the headed Chromium window.
  Type `done` when complete (no further trace will be written).
  ```
- Wait for `done`. Print confirmation. Exit.

## On `abort` keyword

- Write a trace with `approval_state: abort`, `executed: false`, `failure_mode: ok`.
- Exit 0.

---

## Stop conditions (halt-the-run)

Any of these halts the workflow:

- User types `abort` at the approval gate.
- Pre-flight refusal (forbidden surface, forbidden action, Helix, secret).
- High-risk classification (`R-FA-*` rule fires).
- Webclaw returns `auth_required` or `captcha`.
- Playwright MCP unavailable mid-run.
- `selector_drift` on execute.
- Network failure on execute.

Each halt writes a trace (except structural pre-requisite failures, which don't have an action context to trace).

---

## Output contract (per invocation)

```yaml
run_id: <ISO8601>--<slug>
intent: <verbatim>
url:    <verbatim>
action: <enum>
risk_level: low | medium
approval_state: approve | edit | manual | abort | refused
executed: true | false
failure_mode: <one of 10 flags>
trace_path: ~/AI-Agent-Setup/tools/autobrowse/runs/<id>/trace.json
before_snapshot: <path | null>
after_snapshot:  <path | null>
```

This output is what the operator sees; the trace JSON is the full record.

---

## What this workflow does NOT do

- Does NOT log in.
- Does NOT solve CAPTCHAs.
- Does NOT submit forms.
- Does NOT chain actions.
- Does NOT execute autonomously — every action requires an explicit `approve`.
- Does NOT touch Helix surfaces or AI-chat surfaces.
- Does NOT modify settings, payment info, or account state.
- Does NOT install anything.
- Does NOT run in headless mode.

---

## Related

- Plan: [[18 - Autobrowse Layer B Plan]] (in vault).
- Sandbox: `~/AI-Agent-Setup/tools/autobrowse/` — README, action-contract.md, risk-policy.md, trace-schema.md, runbook.md, failure-modes.md.
- Skill: `~/AI-Agent-Setup/.claude/skills/autobrowse.md`.
- Sibling workflow: `~/AI-Agent-Setup/.claude/workflows/council-auto-dispatch.md` (Mode B v1).
- Dependency: Webclaw v0 — `~/AI-Agent-Setup/.claude/skills/webclaw.md`.
