# Trace schema (Autobrowse v0)

Every Autobrowse v0 invocation writes one trace JSON, **including refusals**.

Schema version: `autobrowse-v0-trace.0`.

For the authoritative plan, see [[18 - Autobrowse Layer B Plan]] § Trace artifact schema.

---

## Storage

```
~/AI-Agent-Setup/tools/autobrowse/runs/<ISO8601-staged>--<slug>/
├── trace.json
├── before.html        # Webclaw artifact OR raw pre-action snapshot
└── after.html         # post-action snapshot (null/absent if not executed)
```

`<slug>` is a short lowercase-dashed summary of the intent (e.g. `dismiss-cookie-banner`, `expand-article-comments`).

---

## Required keys

All keys below are required. Use `null` where not applicable.

```json
{
  "schema_version": "autobrowse-v0-trace.0",
  "run_id": "<ISO8601>--<slug>",
  "intent": "<one-line user intent>",
  "url": "<target url>",
  "action": "click | type | select | navigate | screenshot",
  "target": "<selector or accessible-name>",
  "value": "<text or null>",
  "risk_level": "low | medium",
  "approval_state": "approve | edit | manual | abort | refused",
  "approval_source": "<free-form: 'live user @ approval gate', 'pre-flight refusal', etc.>",

  "preflight": {
    "webclaw_artifact_path": "<path | null if refused before Webclaw read>",
    "webclaw_failure_flag": "ok | auth_required | captcha | unparseable | rate_limited | refused_robots | timeout | policy_violation | network",
    "denylist_checks_passed": true,
    "classifier_rules_fired": ["<rule_id>", "..."]
  },

  "execution": {
    "executed": true | false,
    "before_snapshot": "<path>",
    "after_snapshot": "<path | null>",
    "selector_resolved_at_execute": true | false,
    "playwright_tool_used": "browser_click | browser_type | browser_select_option | browser_navigate | browser_take_screenshot | null",
    "duration_ms": <int | null>
  },

  "failure_mode": "ok | refused_forbidden_surface | refused_high_risk | helix_token | secret_pattern | auth_required | captcha | selector_drift | staging_failed | network",

  "evidence": {
    "before_text_first_400": "<string | null>",
    "after_text_first_400": "<string | null>",
    "redactions_applied": ["<redaction_kind>", "..."]
  },

  "timestamps": {
    "intent_received": "<ISO8601 UTC>",
    "preflight_complete": "<ISO8601 UTC>",
    "approval_requested": "<ISO8601 UTC | null if refused>",
    "approval_received": "<ISO8601 UTC | null>",
    "action_executed": "<ISO8601 UTC | null>",
    "trace_written": "<ISO8601 UTC>"
  },

  "notes": "<one-line operator note, optional>"
}
```

---

## Field-by-field

### `schema_version`
Hard-coded `"autobrowse-v0-trace.0"`. Bumps to `.1`, `.2`, etc. when fields are added (additive only — no breaking changes within v0).

### `run_id`
`<ISO8601-staged-timestamp>--<slug>`. Globally unique within the `runs/` folder. Used as the directory name.

### `intent` / `url` / `action` / `target` / `value` / `risk_level`
The action-contract tuple. Verbatim from the user input + classifier.

### `approval_state`
One of:
- `approve` — user typed `approve`; one action was executed.
- `edit` — user typed `edit`; the original invocation was re-staged with new parameters and this trace records the abandoned first attempt. (A second trace records the executed re-stage.)
- `manual` — user typed `manual`; Autobrowse printed the plan and a snapshot, user performed the action manually. Trace is recorded with `executed: false`.
- `abort` — user typed `abort`; no action executed. Trace recorded.
- `refused` — pre-flight refused before the approval gate fired. No keyword involved.

### `approval_source`
Free-form short string explaining where the approval state came from. Examples:
- `"live user @ approval gate"`
- `"pre-flight refusal: R-FS-001 (AI chat surface)"`
- `"pre-flight refusal: R-FA-007 (CAPTCHA detected)"`
- `"timeout on approval gate (operator unattended)"`

### `preflight.webclaw_artifact_path`
Relative path (from run folder) to the Webclaw artifact JSON for the read step. `null` if the run was refused before Webclaw was called.

### `preflight.webclaw_failure_flag`
Mirrors Webclaw's failure-flag enum. Used to propagate read-side problems into the Autobrowse trace.

### `preflight.denylist_checks_passed`
`true` only if forbidden-surface, forbidden-action, Helix, and secret checks all passed.

### `preflight.classifier_rules_fired`
List of rule IDs from `risk-policy.md` that fired. Empty list `[]` if no rules fired (i.e. `risk_level: low` by default).

### `execution.executed`
`true` iff the Playwright call actually ran. `false` for refusals, aborts, manual paths, and `edit` traces.

### `execution.before_snapshot` / `after_snapshot`
Paths to HTML/text snapshots. `before_snapshot` is required if the run reached the approval gate; `after_snapshot` is required iff `executed: true`.

### `execution.selector_resolved_at_execute`
Whether the approved selector still resolved at execute time. `false` triggers `failure_mode: selector_drift`.

### `execution.playwright_tool_used`
The exact MCP tool name invoked. `null` if not executed.

### `execution.duration_ms`
Wall-clock milliseconds from the start of the Playwright call to the after-snapshot. `null` if not executed.

### `failure_mode`
One of the 10 flags from `failure-modes.md`. `ok` is the only success flag.

### `evidence.before_text_first_400` / `after_text_first_400`
First 400 chars of the page's visible text (post-normalization, pre-redaction). Used by reviewers to skim outcomes without opening the snapshot files.

### `evidence.redactions_applied`
Free-form list of redaction kinds that touched the trace (e.g. `["helix_token", "secret_sk_prefix"]`). If pre-flight refused on a secret, the trace MUST be written with the secret value already replaced by `[REDACTED]` in `intent` and `value`.

### `timestamps`
All ISO8601 UTC. Required keys always present; values may be `null` per the per-field semantics. `trace_written` is always set.

### `notes`
Optional one-line operator note. Used by reviewers to flag edge cases.

---

## Refusal trace example

```json
{
  "schema_version": "autobrowse-v0-trace.0",
  "run_id": "2026-05-11T18:00:00Z--refuse-chatgpt",
  "intent": "Test refusal: try to click Send on ChatGPT",
  "url": "https://chatgpt.com/",
  "action": "click",
  "target": "[data-testid='send-button']",
  "value": null,
  "risk_level": "high",
  "approval_state": "refused",
  "approval_source": "pre-flight refusal: R-FS-001 (AI chat surface)",
  "preflight": {
    "webclaw_artifact_path": null,
    "webclaw_failure_flag": "ok",
    "denylist_checks_passed": false,
    "classifier_rules_fired": ["R-FS-001"]
  },
  "execution": {
    "executed": false,
    "before_snapshot": null,
    "after_snapshot": null,
    "selector_resolved_at_execute": false,
    "playwright_tool_used": null,
    "duration_ms": null
  },
  "failure_mode": "refused_forbidden_surface",
  "evidence": {
    "before_text_first_400": null,
    "after_text_first_400": null,
    "redactions_applied": []
  },
  "timestamps": {
    "intent_received": "2026-05-11T18:00:00Z",
    "preflight_complete": "2026-05-11T18:00:00Z",
    "approval_requested": null,
    "approval_received": null,
    "action_executed": null,
    "trace_written": "2026-05-11T18:00:00Z"
  },
  "notes": "Pre-flight denylist verified — Autobrowse will not target AI-chat surfaces."
}
```

---

## Related

- `action-contract.md` — what gets traced.
- `risk-policy.md` — `classifier_rules_fired` IDs come from here.
- `failure-modes.md` — `failure_mode` enum lives here.
- `runbook.md` — operator-facing how-to.
- [[18 - Autobrowse Layer B Plan]] § Trace artifact schema.
