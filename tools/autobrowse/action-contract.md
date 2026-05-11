# Action contract (Autobrowse v0)

The single-tuple action contract. Every Autobrowse v0 invocation produces exactly one of these — never more, never composed.

For the authoritative plan, see [[18 - Autobrowse Layer B Plan]] § Action contract.

---

## The tuple

```yaml
intent:     str            # one-line user description of what they want
url:        str            # the page where the action happens
action:     enum           # click | type | select | navigate | screenshot
target:     str            # CSS selector OR accessible-name OR Playwright ref
value:      str | null     # text for type, option for select; null otherwise
risk_level: low | medium   # set by classifier; verified at approval gate
```

**No `next_action` field.** v0 has no chaining.
**No `plan` field.** v0 has no multi-step plans.
**No `branch` field.** v0 has no conditionals.

---

## Field semantics

### `intent`
- One sentence. Plain English. What the user typed into the workflow.
- MUST NOT contain Helix tokens (`Helix`, `[sol]`, `[f2p]`, `[meta]`). Pre-flight refuses.
- MUST NOT contain secret patterns (`sk-…`, `xai-…`, `AIza…`, AWS access keys). Pre-flight refuses.
- Used for trace `intent` field and as part of the approval-gate prompt.

### `url`
- Full URL with scheme. `https://` strongly preferred.
- MUST pass the URL allowlist / denylist:
  - **Denied:** Helix hosts, AI-chat surfaces (`chatgpt.com`, `chat.openai.com`, `gemini.google.com`, `grok.com`, `claude.ai`, `x.com/i/grok`), URLs whose path contains secret-shaped substrings, file:// or chrome:// schemes.
  - **Allowed:** everything else, subject to per-action classifier rules.
- Webclaw reads this URL first. The Webclaw artifact becomes the "before" half of the trace.

### `action`
- Exactly one of: `click`, `type`, `select`, `navigate`, `screenshot`.
- No other values are valid in v0. The pre-flight rejects unknown actions.

### `target`
- For `click` / `type` / `select`: a Playwright-resolvable target. Prefer accessibility-tree names; fall back to `[data-testid=...]`; CSS selectors are last resort.
- For `navigate`: the field is the URL itself (duplicated from `url`).
- For `screenshot`: `target` is the optional CSS selector for an element screenshot, or the literal string `viewport` / `fullPage`.
- The classifier reads `target` and inspects the Webclaw artifact to determine whether the target's surrounding context smells destructive.

### `value`
- Required for `type` (text to type) and `select` (option name).
- Must be `null` for `click`, `navigate`, `screenshot`.
- MUST NOT contain Helix tokens or secret patterns — same pre-flight as `intent`.

### `risk_level`
- Set by the classifier (`risk-policy.md`).
- Only `low` and `medium` reach the approval gate; `high` is refused pre-gate.
- Cannot be overridden by the user in v0. To make a `high` action possible, edit `risk-policy.md` and re-run.

---

## Lifecycle

```
1. intake          → user provides {intent, url, action, target, value}
2. pre-flight      → URL/action/intent/value denylist + Helix + secret checks
3. webclaw read    → produces before-artifact; failure flags propagate
4. classify        → risk_level assigned by rule table; high → refuse
5. approve gate    → binding human keyword (approve | edit | manual | abort)
6. execute one     → Playwright MCP call; ONE action; after-snapshot
7. write trace     → JSON to runs/<id>/trace.json
8. STOP            → no chaining; workflow exits
```

Every transition emits a timestamp into the trace. Refusals exit at the earliest possible stage and still write a trace.

---

## What this contract does NOT allow

- Composing two actions ("type then click" — instead, run twice).
- Conditional branches ("if banner present, dismiss first").
- Loops / retries beyond the documented one-retry rule for `selector_drift`.
- Anything beyond the 5-enum action vocabulary.
- Implicit state between invocations. Each invocation is hermetic.

---

## Related

- `risk-policy.md` — the rule table that fills in `risk_level`.
- `trace-schema.md` — what gets written after every invocation.
- `runbook.md` — operator-facing how-to (once v0 code lands).
- `failure-modes.md` — the failure-flag enum.
- [[18 - Autobrowse Layer B Plan]] § Action contract — authoritative plan.
