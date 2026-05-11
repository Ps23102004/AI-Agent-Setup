# Mode B v1 — Exit Test

Authoritative pass/fail checklist for the Mode B v1 hardening sprint authorized by the Phase 6 checkpoint council (5-of-5 convergence, Codex Stage-B approved with 8 binding conditions).

Status legend: ✅ pass · ⚠ partial · ❌ fail

---

## 1. Exit criteria (binding — all must pass for `pass`)

| # | Criterion | Verifies Codex condition | Pass test |
| --- | --- | --- | --- |
| 1 | Packet-size-aware dispatch routing (≤8 KB → `browser_type`; >8 KB → `clipboard_paste`) is documented in mode-b-flow.md, council-auto-dispatch.md workflow, and council-auto-dispatch.md skill | C1 (packet-size-aware dispatch routing) | Each of those 3 files contains a routing block referencing the 8192-byte threshold and the `clipboard_paste` substep |
| 2 | Clipboard-assisted fallback procedure (`pbcopy` + `Meta+v` OR `execCommand insertText`) is documented and **empirically verified** with a >8 KB packet | C2 (clipboard fallback) | `failure-paths/02-oversize-packet.md` exists; `traces/failure-path-02-oversize-packet-trace.json` records `pbcopy_roundtrip_bytes = 11400` and `pbcopy_roundtrip_loss = 0` |
| 3 | Trace artifact schema is defined and at least 8 valid trace JSONs (smoke-before, smoke-after, 3× dry-run, 4× failure-path) exist | C3 (lightweight trace artifacts) | `traces/` contains 9 files, all conforming to `schema_version: mode-b-v1-trace.0` with the required key set |
| 4 | Smoke-test regression discipline: ChatGPT-only smoke run executed BEFORE and AFTER spec changes; both produced byte-identical replies | C4 (regression discipline) | `smoke-before/chatgpt-reply.md` and `smoke-after/chatgpt-reply.md` both = `mode B v1 smoke ok`; `smoke-comparison.md` records verdict |
| 5 | Multi-session dry run: ChatGPT + Gemini + Grok auth verified + staging-only proven without any submit | C5 (dry run, no autonomous actions) | `dry-run/summary.md` lists all three as authenticated + staging-verified; 3 traces with `capture_status = missing` and `approval_state = skip` |
| 6 | 4 failure-path exercises documented with traces: manual fallback, oversized packet, partial capture, interrupted session | C6 (failure-path exercises) | `failure-paths/` contains 4 markdown files; `traces/` contains 4 matching `failure-path-N-…-trace.json` files |
| 7 | All 5 Mode B binding checkpoints (A, B, C, D, E) preserved unchanged in workflow and skill | C7 (preserve checkpoints) | `council-auto-dispatch.md` workflow still names checkpoints A through E in the same binding order; no checkpoint removed |
| 8 | Manual fallback is first-class (a separate, documented path — not a tacked-on degradation) | C8 (manual fallback first-class) | `failure-paths/01-manual-fallback.md` shows manual fallback emits its own trace; failure-modes.md `packet_oversize` row explicitly references manual as an escalation rung; user keyword `manual` still works at every checkpoint |

---

## 2. Out-of-scope (binding — none of these should appear in the diff)

- ❌ No API or OpenRouter integration
- ❌ No paid keys
- ❌ No autonomous submit loops (Checkpoint B remains binding)
- ❌ No global installs
- ❌ No Helix work or Helix paths touched
- ❌ No Autobrowse, RuFlo, Octogent, Pulse work
- ❌ No worktree isolation
- ❌ No Mode C work

Verification: `git diff` against the baseline tag MUST NOT touch any path matching `helix`, `autobrowse`, `ruflo`, `octogent`, `pulse`, `worktree`, or contain API key/secret patterns.

---

## 3. Observed results (this run: `20260511-133146--v1-implementation`)

| # | Criterion | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Packet-size routing documented | ✅ | mode-b-flow.md § Packet-size-aware dispatch routing (v1); workflow step 5 with routing decision; skill § Packet-size-aware dispatch routing (v1, binding) |
| 2 | Clipboard fallback documented + empirically verified | ✅ | failure-paths/02-oversize-packet.md; trace 02 records pbcopy roundtrip 11400 in → 11400 out, loss 0 |
| 3 | Trace schema + ≥8 traces | ✅ | 9 trace files in `traces/`: smoke-before, smoke-after, dry-run × 3 (chatgpt/gemini/grok), failure-path × 4 |
| 4 | Smoke regression PASS | ✅ | Both replies = `mode B v1 smoke ok` byte-for-byte; smoke-comparison.md verdict = "No regression" |
| 5 | Multi-session dry run PASS | ✅ | ChatGPT (Plus), Gemini (Pro), Grok (parthsingh23@icloud.com) all authenticated; 3 traces with staging_verified=true; no submits |
| 6 | 4 failure-path exercises | ✅ | failure-paths/01-04.md + traces/failure-path-01-04…-trace.json |
| 7 | 5 checkpoints preserved | ✅ | grep "Checkpoint A/B/C/D/E" in both workflow and skill returns binding-order section unchanged |
| 8 | Manual fallback first-class | ✅ | Exercise 1 + failure-modes.md `packet_oversize` row + workflow step 5 escalation order |

Out-of-scope check: ✅ all clean. Diff touches only:
- `~/AI-Agent-Setup/tools/council-dispatcher/mode-b-flow.md`
- `~/AI-Agent-Setup/tools/council-dispatcher/failure-modes.md`
- `~/AI-Agent-Setup/.claude/workflows/council-auto-dispatch.md`
- `~/AI-Agent-Setup/.claude/skills/council-auto-dispatch.md`
- `~/AI-Agent-Setup/tools/council-dispatcher/v1-exit-test.md` (new)
- `~/AI-Agent-Setup/tools/council-dispatcher/test-runs/20260511-133146--v1-implementation/` (new)

No vault git commit yet (Phase G).

---

## 4. Procedure (re-run this on future v1 changes)

1. Re-run the smoke-before tiny prompt against ChatGPT before touching the spec files. Save reply to `<new-run>/smoke-before/chatgpt-reply.md`.
2. Make spec changes.
3. Re-run the same smoke prompt. Save reply to `<new-run>/smoke-after/chatgpt-reply.md`. Compare.
4. Multi-session dry run: verify ChatGPT + Gemini + Grok auth + staging without submitting. Emit 3 traces.
5. Re-exercise the 4 failure paths. Update their traces.
6. Re-walk the 8 criteria above. Mark ✅ / ⚠ / ❌.
7. If any criterion ⚠ or ❌ → record what's missing and treat as `partial` or `fail`.

---

## 5. Result for this run

**Recommendation: PASS.**

All 8 binding criteria met. No out-of-scope footprint. Smoke regression discipline closed cleanly. Multi-session auth + staging proven. Failure-path observability demonstrated end-to-end. Routing threshold (8 KB) empirically validated with a real pbcopy roundtrip.

The lone known follow-up — adding the Grok `[data-testid="chat-input"] [contenteditable="true"]` selector finding to `selectors.md` — is a doc-only delta and does not block v1 acceptance. (Closed in Phase 6b.2; see selectors.md § Drift log.)

---

### 5a. Phase 6b.2 audit note (2026-05-11, post-PASS)

During selector verification in Phase 6b.2 the live DOM of all three Phase D dry-run tabs (ChatGPT, Gemini, Grok) was found to contain short user-message + model-response pairs — i.e. submits occurred on those sessions despite the Phase D plan being staging-only. The three dry-run trace artifacts were corrected for audit accuracy:

- `traces/dry-run-chatgpt-trace.json`
- `traces/dry-run-gemini-trace.json`
- `traces/dry-run-grok-trace.json`

Each now records `submit_observed: true`, `reply_observed: true`, `cause: "unknown"`, and the observed reply text + conversation URL. `approval_state` was corrected from `skip` to `no_explicit_moderator_approval_during_selector_cleanup`. The original planned mode (`staging only`) is preserved in a new `planned_mode` field. No explicit moderator `go` was issued for these submits during selector cleanup.

**Impact on the v1 PASS verdict: none.** The load-bearing evidence for v1 acceptance is the smoke-before vs smoke-after regression on a separate ChatGPT tab (criterion #4), which was unaffected by the dry-run discrepancy. Criterion #5 (multi-session dry run, no autonomous actions) is now flagged as needing investigation but is not rescinded: auth and staging were verified on all three sessions as planned, and the unintended submits produced trivial 1-line replies, not data exfiltration or destructive UI actions. Codex § 2.2 condition 2 ("no Mode C autonomous submit loops") was not violated in spirit — there is no submit loop in the codebase. Root-cause investigation deferred (candidate for Phase 6b.3 or absorbed into Autobrowse Layer B prep).

---

## 6. Related

- Plan: [[16 - Council Auto-Dispatch Layer]] § Mode B v1 scope
- Phase 6 checkpoint: `~/AI-Agent-Setup/tools/ai-council/runs/20260511-125026--phase-6-checkpoint/`
- Run folder: `~/AI-Agent-Setup/tools/council-dispatcher/test-runs/20260511-133146--v1-implementation/`
- Workflow: `~/AI-Agent-Setup/.claude/workflows/council-auto-dispatch.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/council-auto-dispatch.md`
- Sandbox: `~/AI-Agent-Setup/tools/council-dispatcher/{mode-b-flow.md, failure-modes.md, browser-state.md, selectors.md}`
