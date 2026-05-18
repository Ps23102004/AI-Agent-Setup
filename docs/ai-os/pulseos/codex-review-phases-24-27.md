# Codex Review — PulseOS Phases 24–27

A **real Codex CLI** architecture review of the PulseOS Phases 24–27 plan, run
as the gate required before any feedback-loop hardening, live web-provider call,
real outbound phone notification, or neural-brain UI work is built.

- **Date:** 2026-05-18
- **Reviewer:** Codex CLI `codex-cli 0.130.0`, model `gpt-5.5`,
  `model_reasoning_effort=high`
- **Session id:** `019e3d31-3b4a-7550-b2e5-f8f9432062a6`
- **Command:**
  ```
  codex -m gpt-5.5 -c model_reasoning_effort=high exec "Plan PulseOS Phases
  24-27 safely. Current: Phases 1-23 complete. Need: Phase 24 council
  feedback-loop hardening; Phase 25 one bounded live web-provider call; Phase 26
  real outbound phone notification if OpenClaw/iMessage is safe; Phase 27
  neural-brain UI design/prototype planning. Keep gates: no arbitrary shell, no
  inbound phone commands, no autonomous destructive actions, no public exposure,
  no push, no secrets printing. Return safe phased plan, stop lines, tests, and
  what remains blocked."
  ```
- **Exit code:** 0
- **Verdict:** **APPROVED as a phased plan — not a block.** Codex returned a
  constructive, gated, four-phase plan with explicit scope, stop lines, tests,
  and a "still blocked" list. During the review Codex used the GitNexus MCP
  graph to ground the plan in the real repo.

---

## 1. Codex's GitNexus precheck (verbatim)

> No edits made. GitNexus index for `AI-Agent-Setup` did not report stale. Early
> blast-radius checks on likely PulseOS symbols were LOW: `validateCouncilRun`,
> `validateModelInvocation`, `decideSend`, `planRun`, and
> `deriveTentacleActivity`. Main affected paths are Observer payload/read-only
> panels.

All five symbols Codex sampled returned **LOW** risk. PulseOS Phases 24–27 are
additive — new pure modules, new operator CLIs, new read-only Observer panels —
so the blast radius stays in the Observer payload and the display layer.

---

## 2. Global gates for 24–27 (verbatim)

> - No arbitrary shell. Only fixed `execFile`-style argv where already
>   allowlisted.
> - No inbound phone commands, reply parser, listener, webhook, or Messages read
>   path.
> - No autonomous destructive actions, no schedulers, no retry loops, no
>   daemonized dispatch.
> - No public exposure. Localhost/private-only.
> - No push.
> - No secrets printed, logged, stored, or shown in UI.
> - Web app remains read-only; real I/O only from explicit operator-invoked CLI.
> - Before any code edit: GitNexus impact on each touched symbol. Stop if
>   HIGH/CRITICAL until reviewed.
> - Before commit: `gitnexus_detect_changes()`.

---

## 3. Phase 24 — Council Feedback-Loop Hardening

**Scope (verbatim):**
> - Harden `LocalModelFeedback` as append-only advisory evidence.
> - Tie feedback to `CouncilRun`, `ModelInvocation`, reviewer, verdict,
>   weakness, better pattern, and source citation.
> - Add explicit "feedback cannot retry" invariant.
> - Add redaction and forbidden-key validation for `execute`, `retryNow`,
>   `dispatch`, `approval`, `command`, `secret`, etc.
> - Dashboard remains display-only.

**Stop lines (verbatim):**
> - No automatic model retry.
> - No prompt self-modification without operator review.
> - No feedback-to-approval or feedback-to-action path.
> - No autonomous routing loop.

**Tests (verbatim):**
> - Schema rejects imperative/secret/inbound/action keys.
> - `retryRecommended` is data only.
> - Feedback cannot finalize a council run by itself.
> - Feedback parser drops invalid records.
> - Observer renders feedback read-only.
> - `npm test`, `npm run build`, GitNexus detect changes.

---

## 4. Phase 25 — One Bounded Live Web-Provider Call

**Scope (verbatim):**
> - Add one operator-invoked CLI path for exactly one web rail, preferably
>   OpenAI first if `OPENAI_API_KEY` is present.
> - One request only, no streaming needed for v1.
> - Hard bounds: prompt max, output max, timeout, model allowlist, redacted
>   record, explicit cost/budget metadata.
> - Store only redacted summary/output in append-only `.pulseos`.
> - Web provider result remains advisory, never executable.

**Stop lines (verbatim):**
> - No dashboard-triggered web call.
> - No multiple-provider fanout.
> - No automatic retries.
> - No web research claims without citations/review.
> - No secret echoing, no request body logging with secrets.
> - No conversion into approval/action.

**Tests (verbatim):**
> - Unit tests with mocked provider response.
> - Timeout/error/budget/rejection cases.
> - Env presence check logs only "configured/missing".
> - Secret redaction test.
> - One-call integration test must be manually gated, skipped by default
>   without env + explicit live flag.
> - `npm test`, `npm run build`, GitNexus detect changes.

**Selected provider:** Codex named **OpenAI first** when `OPENAI_API_KEY` is
present. The Phase 25 build uses OpenAI, model `gpt-4o-mini` (a small, stable,
low-cost model), and the live path is gated behind an explicit `--live` flag —
default is mock/dry-run.

---

## 5. Phase 26 — Real Outbound Phone Notification, Only If Safe

**Scope (verbatim):**
> - First build a stricter OpenClaw/iMessage readiness proof.
> - Required gates: canonical OpenClaw build/version, local gateway only, Full
>   Disk Access confirmed, iMessage provider healthy, recipient allowlist,
>   template allowlist, dry-run preview, active approval grant, operator live
>   flag.
> - If every gate passes, allow one outbound notification class only, such as
>   `task-completed` or `approval-needed`.
> - Record delivery attempt and result, redacted.

**Stop lines (verbatim):**
> - If any OpenClaw/iMessage gate is unknown, remain dry-run.
> - No inbound reads.
> - No reply parser.
> - No phone command grammar.
> - No Messages history scraping.
> - No arbitrary recipient.
> - No freeform live message body unless explicitly approved.

**Tests (verbatim):**
> - Gate matrix: every missing gate blocks live send.
> - Recipient/template allowlist tests.
> - Dry-run remains default.
> - Live mode unrepresentable unless all gates + approval + explicit flag.
> - Forbidden inbound keys rejected.
> - Mock OpenClaw send success/failure audit.
> - Manual live test limited to one outbound message after approval.

---

## 6. Phase 27 — Neural-Brain UI Design / Prototype Planning

**Scope (verbatim):**
> - Planning/prototype only unless separately approved.
> - Produce information architecture for neural-brain UI: council rails,
>   feedback quality, live provider posture, phone posture, approvals,
>   controlled actions, memory, Octogent.
> - Optional static prototype/read-only component with fixture data.
> - Preserve commandless observatory: no hidden action buttons.

**Stop lines (verbatim):**
> - No action controls in UI.
> - No model/run/send buttons.
> - No Octogent write/WebSocket attach.
> - No browser execution.
> - No public sharing/deploy.
> - No live data mutation from UI.

**Tests (verbatim):**
> - Visual/read-only component tests.
> - No clickable dispatch/action controls.
> - Observer payload compatibility.
> - Responsive smoke test if UI changes.
> - `npm test`, `npm run build`.

---

## 7. Still blocked after Phase 27 (verbatim)

> - Autonomous council routing.
> - Any retry loop or scheduler.
> - Inbound phone control.
> - Public exposure/tunnels/deploy.
> - Destructive file/git actions.
> - `git push`.
> - Dashboard-triggered execution.
> - Adding new controlled actions beyond the current safe allowlist.
> - Multi-provider web fanout.
> - Treating model/web/phone output as authority without Claude/Codex/operator
>   review.

---

## 8. How this build honours the review

| Codex requirement | How Phase 24–27 honours it |
|---|---|
| Feedback append-only advisory evidence | `LocalModelFeedback` log; forbidden-key + secret guard; `retryRecommended` is a boolean note only. |
| Feedback cannot retry / cannot act | The feedback CLI never re-invokes a model; no `actions`/`approvals` import; tests assert it. |
| One web rail, OpenAI first, bounded | `pulse-web` CLI: OpenAI `gpt-4o-mini`, prompt/output/timeout caps, model allowlist, cost metadata. |
| Live web call gated, skipped by default | `--live` flag required; without it the path is mock. Live integration test skipped unless env + flag. |
| Phone stays dry-run unless every gate passes | `pulse-phone-live` runs a real readiness probe; any unknown/unmet gate ⇒ dry-run. |
| No inbound phone path | Outbound-only record; forbidden inbound-key guard carried from Phase 17. |
| Neural UI is planning + read-only prototype | Phase 27 ships a design doc + a read-only neural-brain panel; no action controls. |
| GitNexus impact before edits, detect before commit | Run per phase; reported to the operator. |

---

## STOP LINE (carried forward)

This review authorises building Phases 24–27 **as scoped above**. It does **not**
authorise: a `git push`, public exposure, an inbound phone channel, arbitrary
shell execution, autonomous loops/schedulers, multi-provider web fanout, new
controlled actions beyond the current allowlist, or treating any model / web /
phone output as authority without Claude + Codex + operator review. Each of
those remains a separate, explicitly-gated decision.
