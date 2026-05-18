# PulseOS — Phase 21: Browser Layer (planning only)

Phase 21 is **planning only**. PulseOS can record and display a `BrowserPlan` —
a proposal to do ONE read-only thing in a browser — but it opens no browser,
drives no Autobrowse, and executes nothing.

- **Date:** 2026-05-18
- **Reviewed by:** Codex CLI — `codex-review-phases-15-23.md` (boundary:
  "planning only by default; no browser action execution from PulseOS;
  Autobrowse stays human-gated, one-action max, no login/payment surfaces").
  Codex's exit criteria — "PulseOS can display browser plans, risk
  classification, target URL, proposed single action, and manual approval
  status" — approves the read-only display prototype below.
- **Posture:** planning + display only — no browser is ever opened.

## What was built

| Artefact | What it is |
|----------|------------|
| `lib/pulse/browser-plan.ts` | The `BrowserPlan` model — pure: action allowlist, URL guard, validation. |
| `lib/pulse/browser-plan.test.ts` | 17 tests. |
| `scripts/pulse-browser-plan.mjs` | `actions` / `record` / `list` CLI — records plans, runs nothing. |
| `scripts/pulse-browser-plan.test.ts` | 8 parity + behaviour tests. |
| `components/observer/browser-plans.tsx` | Read-only dashboard panel. |
| `lib/server/observer-source.ts` | Adds `browserPlans` to the Observer payload. |

## The BrowserPlan

A `BrowserPlan` is an append-only **proposal** record. It describes a single
read-only browser action; it is never executed by PulseOS.

- **`proposedAction`** — one of the 4 READ-ONLY kinds: `navigate`, `read-page`,
  `screenshot`, `extract-text`. A mutating / auth / payment action (`login`,
  `submit`, `purchase`, `checkout`, `fill-form`, `click`, `delete`, …) is **not
  representable** — validation rejects it, and those words are forbidden keys.
- **`targetUrl`** — must be a plain `http`/`https` URL. `javascript:`, `file:`,
  and `data:` URLs are rejected.
- **`risk`** — `low` / `medium` / `high`, operator-classified.
- **`approvalStatus`** — starts `unreviewed`; the CLI never auto-approves a plan.
- **URL concern flag** — `flagUrlConcern` marks a URL that mentions
  `login` / `checkout` / `payment` / `admin` so the display can warn — advisory
  only; the plan is still read-only.

## No browser is opened — structural

`browser-plan.ts` imports nothing from a browser driver, Playwright, or
Autobrowse, and nothing from `actions` / `action-gateway` / `controlled-actions`.
`pulse-browser-plan.mjs` only reads/writes `.pulseos/browser-plans.jsonl`. There
is no `run`, no `open`, no `execute` command — a plan can never become a run.

## What stays deferred (the spec)

A future, separately-gated phase could wire a plan to a **human-driven,
one-action, read-only** browser step via Autobrowse. That step would require,
at minimum: a fresh Codex review, an explicit Parth approval per plan, a hard
one-action ceiling, and a hard block on login / payment / settings surfaces.
None of it is built here — Phase 21 ends at the plan record and its display.

## Verification (2026-05-18)

- 370 tests pass (was 351; +19). `npm run build` compiles. Observer serves
  `browserPlans`.
- A read-only plan was recorded via the CLI; a `purchase` plan was rejected by
  validation.

## STOP LINE

A fresh Codex review + Parth approval is required before: opening a browser
from PulseOS, wiring a plan to Autobrowse, or any action beyond the 4 read-only
kinds. Until then the browser layer is planning + display only.
