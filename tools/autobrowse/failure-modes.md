# Failure modes (Autobrowse v0)

Ten enumerated failure flags. Per-flag detection signal + action + recovery.

Schema-aligned with `~/AI-Agent-Setup/tools/council-dispatcher/failure-modes.md` and Webclaw's enum so council briefs and downstream consumers can ingest all three trace shapes without branching.

For the authoritative plan, see [[18 - Autobrowse Layer B Plan]] § Failure modes.

---

## Flag table

| Flag | Detection | Dispatcher action | Operator recovery |
| --- | --- | --- | --- |
| `ok` | Action executed; after-snapshot taken; no error; selector still resolved | Save trace; STOP | n/a |
| `refused_forbidden_surface` | URL matches any `R-FS-*` rule in `risk-policy.md` | Refuse pre-gate; write trace; never prompt user | If the URL was wrong, re-invoke with correct URL. If the surface is intentionally targeted, **do not** override — add the surface to the allowlist via an explicit `risk-policy.md` edit, get it reviewed, commit |
| `refused_high_risk` | Classifier assigned `high` (any `R-FA-*` rule fired) | Refuse pre-gate; write trace; print which rule(s) fired | Re-shape the intent so a different (lower-risk) action achieves the goal. Or invoke `manual` to perform the action by hand. Do NOT edit risk-policy.md just to unblock one run |
| `helix_token` | Helix token (`Helix`, `[sol]`, `[f2p]`, `[meta]`) in intent / url / value | Refuse pre-gate; **redact** the token in the trace; halt | This is a binding refusal. Helix work has its own repos and CLAUDE.md. Re-invoke from inside the appropriate Helix workspace, not from this global setup |
| `secret_pattern` | Secret-shaped substring (`sk-…`, `xai-…`, `AIza…`, AWS access key) in intent / url / value | Refuse pre-gate; **redact** the secret in the trace; halt | Remove the secret from the input. Never paste credentials into intent / url / value |
| `auth_required` | Webclaw pre-read returned `auth_required` OR pre-action snapshot shows login form (`input[type=password]` visible) | Refuse pre-gate; write trace; halt | Log into the session manually in the headed Chromium window using the existing profile dir. Re-invoke after auth completes. **Never automate the login.** |
| `captcha` | Webclaw pre-read OR pre-action snapshot contains CAPTCHA markers | Refuse pre-gate; write trace; **never auto-solve**; halt | Solve the CAPTCHA manually in the headed window. Re-invoke after solving. If CAPTCHA recurs on the same surface twice within 24h, treat that surface as Autobrowse-refusing for the rest of the day |
| `selector_drift` | At execute time, the approved selector no longer resolves | One retry with alternate accessible-name (if action contract carried an OR-set); if still failing → abort, save trace, mark `selector_drift` | Re-snapshot the page, re-invoke with the updated target. Consider whether this surface needs a documented selector OR-set in a future v0.1 selectors doc |
| `staging_failed` | For `type` / `select`: post-action snapshot doesn't reflect the intended value (e.g. typed text didn't land in input) | Mark `staging_failed`; save trace; halt | Re-invoke with a different target (the surface may have an inner contenteditable wrapper, similar to the Grok finding in `council-dispatcher/selectors.md`). Or fall back to `manual` |
| `network` | `browser_navigate` returns a navigation error OR DNS / connection failure during execute | Mark `network`; halt; **no retry in v0** | Check connectivity. Re-invoke once network is healthy. Persistent network issues → use `manual` |

---

## CAPTCHA policy (binding)

Same policy as Webclaw and Mode B:

1. **Detect → halt → never solve.** Autobrowse has no CAPTCHA solver and never integrates one.
2. On detection, the workflow refuses BEFORE the approval gate fires. The operator is not prompted to override.
3. Operator may solve the CAPTCHA manually in the visible Chromium window.
4. Re-invocation requires a fresh Webclaw read (the new page state needs structural verification).
5. Two CAPTCHA events on the same surface within 24h → mark that surface as Autobrowse-refusing for the day. (In-memory only in v0; persisted across restarts is out of scope.)

---

## Refusal-trace discipline (binding)

Every refusal MUST write a trace. Refusal traces are the highest-value observability signal during v0's trial period — they prove the denylist works.

- `failure_mode` reflects WHY the refusal happened.
- `approval_state: "refused"`.
- `executed: false`.
- `classifier_rules_fired` lists the rule IDs that fired.
- `evidence.before_text_first_400` and `after_text_first_400` are `null` (no action ran).
- `evidence.redactions_applied` lists any Helix / secret redactions that touched the trace.

If a refusal trace is silently dropped (no JSON written), that is a v0 bug. The pass criteria for the v0 exit test explicitly requires ≥2 refusal traces in `runs/`.

---

## What this enum does NOT include

- No `rate_limited` flag. v0 executes at most one action per invocation, so per-site rate limits are not a v0 concern. (v1 will add it.)
- No `tos_violation` flag. v0 is conservative-by-default; explicit TOS evaluation is out of scope.
- No `unparseable` flag for Autobrowse itself. (Webclaw's read step has it; that flag propagates via `preflight.webclaw_failure_flag`, not via the top-level Autobrowse `failure_mode`.)
- No `partial_capture` flag. v0 either captures the after-snapshot or it doesn't; partial captures would imply chaining, which v0 doesn't have.
- No `interrupted` flag. v0 invocations are single-action and short; mid-execute interruption is rare enough that we don't treat it specially. If it happens, the trace simply isn't written and the operator re-invokes.

---

## Per-flag recovery flowchart

```
Failure detected
       │
       ▼
   classify → flag
       │
       ▼
┌──────┴───────┐
│              │
auto-refuse   re-runnable
(pre-gate)    by operator
│              │
write trace   write trace
halt          halt
              │
              user re-invokes
              with adjusted tuple
              (no auto-retry in v0)
```

v0 has no automatic retries. Every failure halts; the operator decides whether to re-invoke.

---

## Related

- `risk-policy.md` — the rule table whose IDs land in `classifier_rules_fired`.
- `action-contract.md` — the tuple shape.
- `trace-schema.md` — where these flags get recorded.
- `runbook.md` — exit-test procedure (which exercises refusal flags as a pass criterion).
- `~/AI-Agent-Setup/tools/council-dispatcher/failure-modes.md` — sibling enum for Mode B v1.
- [[14 - Webclaw Plan]] § Failure modes — original enum shape.
- [[18 - Autobrowse Layer B Plan]] § Failure modes — authoritative.
