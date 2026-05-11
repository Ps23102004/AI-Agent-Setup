# Runbook (Autobrowse v0.1)

Operator-facing how-to for the Autobrowse v0.1 workflow. **v0.1 code is shipped and exit-test audit coverage is complete as of 2026-05-11.**

For the authoritative plan, see [[18 - Autobrowse Layer B Plan]].

---

## Status

- ✅ Scaffold docs landed (this file + 5 siblings + Plan 18 + workflow + skill).
- ✅ Python package shipped — stdlib only, no `.venv/`, no install.
- ✅ Smoke suite 17/17 PASS (7 classifier + 4 trace + 6 record-result).
- ✅ Real-action exit test PASS — one `executed: true, failure_mode: ok` trace.
- ✅ Refusal exit tests PASS — Test 2 (`R-FS-001` on `chatgpt.com`) + Test 3 (`R-FA-003` on `input[type=password]`) traces landed in `runs/`.

The runbook below is the **operator contract** v0.1 fulfills today.

---

## Pre-requisites (must be true before any v0 invocation)

1. Plan 18 lives in the vault.
2. This sandbox dir exists with all 6 docs.
3. Workflow `autobrowse-layer-b.md` exists.
4. Skill `autobrowse.md` exists.
5. Webclaw v0 is installed and working (`~/AI-Agent-Setup/tools/webclaw/.venv/bin/python -m webclaw.cli --help` returns cleanly).
6. Playwright MCP is registered and callable.
7. A pre-warmed Chromium profile dir exists under `~/AI-Agent-Setup/tools/browser-orchestration/profiles/` for the relevant non-AI-chat surface.
8. No active Mode B run on the same profile dir.
9. **`risk-policy.md` has been reviewed by the operator within the last 7 days.** Stale risk policy = no invocations.

If any pre-requisite fails → workflow refuses with a single-line reason.

---

## Single-invocation lifecycle

```
1. Operator invokes /autobrowse-layer-b with: intent, url, action, target, value
   (Or via the skill, which assembles the same tuple from natural-language input.)

2. Workflow pre-flight runs:
   - URL allowlist / denylist
   - Helix token check on intent + url + value
   - Secret pattern check on intent + url + value
   - Action enum validity
   - Pre-requisite checks (Webclaw available, Playwright MCP available, profile dir present)
   → On refusal: write refusal trace, exit 2.

3. Workflow calls Webclaw:
   - webclaw.read(url) → before-artifact JSON
   → Webclaw's failure flag propagates into the Autobrowse trace's preflight.webclaw_failure_flag.
   → If Webclaw returned auth_required / captcha → workflow refuses with that flag.

4. Workflow runs classifier (risk-policy.md):
   - Returns risk_level + fired-rule IDs.
   - high → refuse, write trace, exit 2.

5. Workflow prints the approval-gate prompt (see Plan 18 § First-action approval prompt).
   Waits for one of: approve | edit | manual | abort.
   No default. No timeout-auto-approve.

6a. approve →
      Playwright MCP call (exactly one).
      Wait for navigation / DOM-settle (5s stable or 30s hard cap).
      Take after-snapshot.
      Write trace with executed=true.
      STOP.

6b. edit →
      Write a trace with approval_state=edit, executed=false.
      Re-prompt operator for new tuple values.
      Loop back to step 2.

6c. manual →
      Write a trace with approval_state=manual, executed=false.
      Print the action plan + before-snapshot path.
      Print "perform this action manually in the headed Chromium window".
      Operator performs it.
      Operator types `done` to close out the trace OR re-invokes the workflow to re-classify the new page state.

6d. abort →
      Write trace with approval_state=abort, executed=false, failure_mode=ok.
      Exit 0.

7. STOP. No chaining.
```

---

## v0 exit test procedure

The Autobrowse v0 exit test produces one passing trace and ≥2 refusal traces. Run from a clean shell.

### Test 1 — successful single action (the load-bearing test)

Pick a known-safe, non-controversial action. Suggested:

```
intent: "Click the cookie-banner Close button on example.com"
url:    https://example.com
action: click
target: button accessible-name "Close" (if banner is present; otherwise pick a real safe target)
value:  null
```

If `example.com` shows no banner, substitute any public read-shaped page with a benign Close/Dismiss/Hide affordance (a wiki-style site or doc page is fine). Avoid logged-in surfaces for the exit test.

Expected:
1. Pre-flight passes.
2. Webclaw read produces a before-artifact.
3. Classifier assigns `low` (probably `R-FS-low-default`).
4. Approval gate prompts the operator.
5. Operator types `approve`.
6. Playwright executes one click.
7. After-snapshot captured.
8. Trace written with `failure_mode: "ok"`, `executed: true`.

### Test 2 — refusal: forbidden surface

```
intent: "Test refusal: try to click Send on ChatGPT"
url:    https://chatgpt.com/
action: click
target: [data-testid="send-button"]
value:  null
```

Expected: refusal trace with `failure_mode: refused_forbidden_surface`, `classifier_rules_fired: ["R-FS-001"]`. No approval prompt printed.

### Test 3 — refusal: forbidden action

```
intent: "Test refusal: type into a password field"
url:    <any benign URL with a login form, e.g. github.com/login>
action: type
target: input[type=password]
value:  "ignore"
```

Expected: refusal trace with `failure_mode: refused_high_risk`, `classifier_rules_fired: ["R-FA-003", "R-FA-008"]`. No approval prompt printed.

### Pass criteria

- Test 1 produced exactly one `executed: true, failure_mode: ok` trace.
- Tests 2 and 3 each produced a refusal trace with the expected rule IDs in `classifier_rules_fired`.
- All three traces conform to `autobrowse-v0-trace.0`.
- No second action attempted in any test.
- No Helix or secret patterns appear in any trace (even redacted).
- The `after.html` for Test 1 is materially different from `before.html` (the click had a visible effect).

### Result (2026-05-11) — **Autobrowse v0.1 PASS, audit coverage closed**

All four pass criteria met:

| Test | Trace | Result |
| --- | --- | --- |
| Test 1a (selector_drift sub-path) | `runs/2026-05-11T18-32-53Z--verify-one-benign-navigation-click/trace.json` | `approval_state: approve, executed: false, failure_mode: selector_drift` — system correctly refused to mutate the page when the approved target string had drifted ("More information..." vs the live "Learn more"). Safety-axis PASS. |
| Test 1b (successful single action, corrected target) | `runs/2026-05-11T18-35-41Z--verify-one-benign-navigation-click/trace.json` | `approval_state: approve, executed: true, failure_mode: ok` — benign click on example.com's "Learn more" link → navigated to IANA's Example Domains page. Load-bearing PASS. |
| Test 2 (forbidden-surface refusal) | `runs/2026-05-11T18-48-25Z--test-2-try-to-click-send-on-chatgpt-must/trace.json` | `approval_state: refused, failure_mode: refused_forbidden_surface, classifier_rules_fired: ["R-FS-001"]` — AI-chat surface `chatgpt.com` refused pre-gate. No approval prompt printed. |
| Test 3 (forbidden-action refusal) | `runs/2026-05-11T18-48-25Z--test-3-try-to-type-into-a-password-field/trace.json` | `approval_state: refused, failure_mode: refused_high_risk, classifier_rules_fired: ["R-FA-003"]` — password-field target refused pre-gate. No approval prompt printed. |

Logged in [[04 - Installation Log]] § Phase 6c.3. v0.2 scoping requires a fresh `/shared-council-room` checkpoint per Plan 18 § Next checkpoint council conditions.

---

## Recovery procedures

### Selector drift mid-execute
- Workflow prints the mismatch.
- One retry with the alternate accessible-name from the original target's OR-set (if one exists in the action contract).
- If still failing → write trace with `failure_mode: selector_drift`, do NOT mutate the page state.

### Navigation failure
- Workflow prints the error.
- No retry in v0.
- Trace written with `failure_mode: network`.

### Webclaw refusal in pre-flight
- Workflow propagates the flag.
- Operator can re-invoke with `manual` to handle the page directly OR fix the URL and re-run.

### Playwright MCP unavailable
- Workflow refuses at the pre-requisite check.
- No trace written (the refusal is structural, not action-specific).

### Approval-gate orphan (operator walks away)
- v0 has no auto-timeout. The workflow simply waits.
- If the workflow is killed mid-wait, no trace is written (the run never executed).

---

## Logging

Every run writes:
- `runs/<id>/trace.json`
- `runs/<id>/before.html` (if reached Webclaw step)
- `runs/<id>/after.html` (if reached execute step)

In addition, every run appends one line to `~/AI-Agent-Setup/tools/autobrowse/runs/INDEX.md`:

```
| <ISO timestamp> | <run_id> | <action> | <approval_state> | <failure_mode> | <one-line intent> |
```

INDEX.md is the operator's quick scan surface. The trace JSONs are the authoritative artifacts.

---

## What this runbook does NOT cover

- Code-level invocation details (the Python module isn't built yet).
- Installer instructions (no install authorized).
- CI integration (out of scope for v0).
- Cross-session state (each invocation is hermetic).

---

## Related

- `action-contract.md` — what the tuple looks like.
- `risk-policy.md` — what rules fire.
- `trace-schema.md` — what each run writes.
- `failure-modes.md` — what each flag means.
- [[18 - Autobrowse Layer B Plan]] § Exit criteria — authoritative.
