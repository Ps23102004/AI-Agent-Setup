# Autobrowse — sandbox (Layer B v0.1, code shipped + audit complete)

**Status (2026-05-11):** v0.1 code shipped, smoke suite 17/17 PASS, full exit-test audit coverage closed.
- Test 1 (successful single action): PASS — one `executed: true, failure_mode: ok` trace.
- Test 2 (forbidden-surface refusal): PASS — refusal trace, rule `R-FS-001` fired on `chatgpt.com`.
- Test 3 (forbidden-action refusal): PASS — refusal trace, rule `R-FA-003` fired on `input[type=password]`.
- Plus one observed real-world `selector_drift` trace from the Test 1 first attempt (audit-preserved).

See `runs/INDEX.md` for the full audit log. **No install. No `.venv/`. Stdlib-only Python package.**

This directory holds the sandbox docs for Autobrowse Layer B — the **human-gated single-action** web-action layer that sits between Webclaw (read-only) and any future Mode C (autonomous). For the authoritative plan, see [[18 - Autobrowse Layer B Plan]] in the vault.

---

## What's in here

| File / Dir | Purpose |
| --- | --- |
| `README.md` | This file. Orientation. |
| `action-contract.md` | The single-tuple action contract: intent / url / action / target / value / risk_level. |
| `risk-policy.md` | The classifier **rule table** that assigns risk_level. Rule-only, no LLM. |
| `trace-schema.md` | The `autobrowse-v0-trace.0` JSON schema each invocation must emit. |
| `runbook.md` | How to invoke v0.1. Includes the v0 exit-test procedure (now closed; see § v0 exit test result). |
| `failure-modes.md` | The 10 enumerated failure flags + per-flag detection / action / recovery. |
| `autobrowse/` | Python package (stdlib only): `classifier.py`, `trace.py`, `webclaw_bridge.py`, `playwright_bridge.py`, `cli.py`. |
| `scripts/autobrowse.py` | Entry point. Run with `/usr/bin/python3 scripts/autobrowse.py --help`. |
| `tests/` | 3 smoke tests (classifier, trace, record-result). 17/17 PASS. |
| `runs/` | Per-invocation trace folders + `INDEX.md` audit log. Excluded from git except for `README.md` if present. |

---

## Hard guarantees

- **No autonomous browsing.** Every invocation requires one explicit human keyword (`approve`/`edit`/`manual`/`abort`).
- **One action max per invocation.** v0 has no notion of chaining. No "next step." No re-classification.
- **Webclaw read happens first.** Autobrowse cannot act on a page it hasn't structurally read first.
- **Headed Chromium only.** No headless mode.
- **No login automation.** v0 never logs in. Sessions are pre-warmed manually in `~/AI-Agent-Setup/tools/browser-orchestration/profiles/`.
- **No Helix surfaces.** Pre-flight refuses Helix tokens in intent/url/value.
- **No AI-chat surfaces.** Pre-flight refuses `chatgpt.com`, `chat.openai.com`, `gemini.google.com`, `grok.com`, `claude.ai`, `x.com/i/grok` (those belong to Mode B).
- **No payment / settings / login / 2FA / OTP / submit-form surfaces.** Refused before approval gate runs.

---

## Mental model

```
        ┌────────────┐  read-only       ┌──────────────┐
intent →│  Webclaw   │ ────────────────→│   classifier  │ (rule table)
        └────────────┘                  └──────────────┘
                                                │
                                                ▼
                                       ┌──────────────────┐
                                       │ Approval gate    │ (binding)
                                       │  approve / edit  │
                                       │  manual / abort  │
                                       └──────────────────┘
                                                │  approve
                                                ▼
                                       ┌──────────────────┐
                                       │ ONE action       │
                                       │ via Playwright   │
                                       │ MCP              │
                                       └──────────────────┘
                                                │
                                                ▼
                                       trace.json + after.html
                                       (STOP — no chaining)
```

---

## What this sandbox does NOT contain (yet)

- No `webclaw/`-style Python package. v0 ships docs first; code comes after the council gate authorizes v0.1.
- No `runs/` folder yet — first run creates it.
- No `selectors.md`. Selectors are documented per-action inside the trace artifact, not centrally, because Autobrowse v0 doesn't target a fixed set of sites.
- No `REFUSING_SESSIONS.md`. Different from Mode B — Autobrowse doesn't track persistent sessions.

---

## Related

- Plan: [[18 - Autobrowse Layer B Plan]] (in vault) — the authoritative spec.
- Plan: [[14 - Webclaw Plan]] — the read substrate Autobrowse depends on.
- Plan: [[16 - Council Auto-Dispatch Layer]] — Mode B v1 (shares Playwright MCP profile dirs but not scope).
- Workflow: `~/AI-Agent-Setup/.claude/workflows/autobrowse-layer-b.md`.
- Skill: `~/AI-Agent-Setup/.claude/skills/autobrowse.md`.
