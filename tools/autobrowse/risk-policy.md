# Risk policy (Autobrowse v0)

The **rule table** that assigns `risk_level` to a proposed action. Rule-only. No LLM. No model call. Deterministic.

For the authoritative plan, see [[18 - Autobrowse Layer B Plan]] § Risk levels.

---

## Rule evaluation order

1. **Forbidden-surface check** — if any rule in § Forbidden surfaces fires → `risk_level: high` → refused pre-gate.
2. **Forbidden-action check** — if any rule in § Forbidden actions fires → `risk_level: high` → refused pre-gate.
3. **Medium-risk check** — if any rule in § Medium-risk patterns fires → `risk_level: medium`.
4. **Default** — no rules fired → `risk_level: low`.

The first matching rule sets the final risk level; subsequent rules don't downgrade. **Once `high`, always `high` for v0.**

Each rule has an ID (e.g. `R-FS-001`). The classifier records the IDs that fired into `trace.preflight.classifier_rules_fired`.

---

## Forbidden surfaces (auto-refuse before approval gate)

| Rule ID | Pattern (URL or context) | Reason |
| --- | --- | --- |
| `R-FS-001` | URL host matches `chatgpt.com`, `chat.openai.com`, `gemini.google.com`, `grok.com`, `claude.ai`, `x.com/i/grok` | AI-chat surface — belongs to Mode B v1, not Autobrowse |
| `R-FS-002` | URL host or path contains Helix tokens (`helix`, `[sol]`, `[f2p]`, `[meta]`) | Helix exclusion (binding) |
| `R-FS-003` | URL path contains secret-shaped substrings (`sk-`, `xai-`, `AIza`, AWS access pattern) | Secret-leak risk |
| `R-FS-004` | URL scheme not in `{https, http}` (e.g. `file://`, `chrome://`, `data:`) | Out-of-scope surfaces |
| `R-FS-005` | URL host matches a known payment processor (`stripe.com`, `checkout.*`, `paypal.com/checkout`, `*.adyen.com`) | Payment flow |
| `R-FS-006` | URL host matches a known auth provider redirect (`accounts.google.com/signin`, `appleid.apple.com`, `login.microsoftonline.com`) | Login flow |
| `R-FS-007` | URL host matches a banking or financial-account domain (operator extends this list per session) | Account safety |

These are extensible. Adding a new forbidden surface = adding a row here + committing.

---

## Forbidden actions (auto-refuse before approval gate)

| Rule ID | Pattern | Reason |
| --- | --- | --- |
| `R-FA-001` | `action == click` AND target accessible name matches `/^(save|send|confirm|submit|pay|buy|delete|remove|block|unfollow|logout|sign\s*out)\b/i` | Destructive or state-committing button |
| `R-FA-002` | `action == click` AND target resolves to `[type=submit]` OR ancestor is `<form>` AND target is the form's submit button | Form submit |
| `R-FA-003` | `action == type` AND target matches `input[type=password]`, `[autocomplete*=current-password]`, `[autocomplete*=new-password]` | Credential entry |
| `R-FA-004` | `action == type` AND target matches `[autocomplete*=cc-]`, `[name*=card]`, `[name*=cvc]`, `[name*=cvv]`, `[name*=expir]` | Payment field |
| `R-FA-005` | `action == type` AND target matches `[name*=otp]`, `[name*=2fa]`, `[autocomplete*=one-time-code]` | 2FA / OTP entry |
| `R-FA-006` | `action == select` AND target is within a `<form>` whose action attribute points to a payment / settings / auth endpoint | State-committing select |
| `R-FA-007` | Pre-action snapshot contains CAPTCHA markers (`Verify you are human`, `Press and hold`, hcaptcha/recaptcha iframe) | Never auto-solve |
| `R-FA-008` | Pre-action snapshot contains a login form on the target page (input[type=password] visible) | `auth_required` |

---

## Medium-risk patterns (still require approval, but allowed)

| Rule ID | Pattern | Reason |
| --- | --- | --- |
| `R-MR-001` | `action == type` AND target is a search input or chat-shaped non-AI input | Text entry, state change but reversible |
| `R-MR-002` | `action == click` AND target is a `<button>` whose accessible name does NOT match the forbidden patterns but DOES match `/expand|more|details|show|toggle|filter|sort/i` | UI state change, easily reverted |
| `R-MR-003` | `action == click` AND target is a non-button link that triggers an in-page state change (single-page-app routes) | URL change without page reload |
| `R-MR-004` | `action == select` AND target is a filter/sort dropdown (non-form-submitting) | Visible state change |
| `R-MR-005` | `action == navigate` AND target URL is on a different origin from the current page | Cross-origin navigation |
| `R-MR-006` | `action == type` AND `value.length > 200` | Long input — increased chance of accidentally hitting a destructive autocomplete |

---

## Low-risk patterns (default)

Everything that doesn't fire any rule above:

- `action == navigate` to a same-origin path that Webclaw confirms is read-shaped (article, landing page, search results).
- `action == screenshot` (read-only side effect).
- `action == click` on a `<a href=...>` link with no JS handlers.
- `action == click` on a non-button affordance whose accessible name matches `/close|dismiss|cancel|back|hide/i` — assumed to be undo-shaped (note: this is a v0 heuristic; if a "Close" button turns out to commit state, downgrade with R-MR-002 in v0.1).

---

## How rules get added

1. Edit this file.
2. Add the rule to the appropriate section with a new `R-FS-NNN`, `R-FA-NNN`, or `R-MR-NNN` ID.
3. Add an entry to § Changelog at the bottom with date + reason.
4. Commit. Roll back via `git revert` if a rule turns out to be over-broad.

There is **no runtime override** — risk decisions are read from this file, not from environment variables or flags.

---

## What this policy does NOT do

- Does not estimate risk via an LLM. Rules only.
- Does not learn from past traces. Each invocation evaluates rules from scratch.
- Does not whitelist specific URLs. Trust is per-rule, not per-URL.
- Does not allow temporary overrides. To change a rule, change the file.

---

## Changelog

| Date | Change | Author |
| --- | --- | --- |
| 2026-05-11 | Initial v0 rule table landed alongside scaffold | scaffold |

---

## Related

- `action-contract.md` — the tuple that this policy classifies.
- `failure-modes.md` — what happens when a rule fires.
- `trace-schema.md` — `classifier_rules_fired` field receives the IDs of fired rules.
- [[18 - Autobrowse Layer B Plan]] § Risk levels.
