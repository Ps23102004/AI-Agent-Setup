# Obsidian draft — Installation Log entry: PulseOS Phases 24–27

Paste-ready entry for `06 - AI Setup/04 - Installation Log.md` (newest on top).
This is the in-repo draft; the same entry is mirrored to the vault log.

---

### 2026-05-18 — PulseOS Phases 24–27: feedback loop, live web call, real phone, neural-brain UI

- **Work:** Built Phases 24–27 of PulseOS in one supervised run, under a real
  Codex CLI review gate (`codex-review-phases-24-27.md`, `codex-cli 0.130.0`,
  `gpt-5.5`, `model_reasoning_effort=high`, verdict: **approved phased plan —
  not a block**). Codex's GitNexus precheck reported LOW blast radius; every
  touched symbol's impact was LOW before editing.

- **Behaviour (per phase):**
  - **24 — Council feedback loop:** `feedback.ts` + `pulse-council-run feedback`
    / `feedback-list` / `feedback-search`. When Claude/Codex finds a local
    model's council turn weak, the reviewer records a hardened, append-only
    `LocalModelFeedback` — model, prompt, weaknesses, missing context, better
    pattern, retry note, run citation. It is **advisory evidence**: feedback
    cannot retry, dispatch, approve, or act (`retryRecommended` is a boolean
    note; the forbidden-key guard rejects `execute`/`retry`/`dispatch`/
    `approval`/`action`/inbound/secret keys). `pulse-memory` now indexes the
    feedback log into Phase 22 memory with a `feedback-log.jsonl#<id>` citation.
    A read-only `FeedbackPanel` displays it.
  - **25 — Bounded web-provider call:** `web-provider.ts` + `pulse-web` CLI.
    Opens exactly ONE bounded live web path — OpenAI only (Codex's choice),
    `gpt-4o-mini`, behind an explicit `--live` flag. Default is **mock** (no
    network, no key, no cost). Bounds: tiny prompt budget (rejected if over),
    output cap, 256-token cap, timeout, secret redaction, cost metadata. The API
    key is read from `.env.local` at call time — never printed, logged, or
    stored. The live call was **exercised**: a real HTTPS request reached
    `api.openai.com`, authenticated, and returned HTTP 429 (account quota
    exhausted) — handled gracefully ($0 cost, honest `error` record, no crash).
    A `WebCalls` panel displays each call marked real/mock + advisory.
  - **26 — Real outbound phone notification (gated):** `phone-live.ts` +
    `pulse-phone-live` CLI. Builds the gated live path: a stricter 9-gate
    OpenClaw/iMessage readiness proof and a send that *can* transmit a real
    checkpoint notification — but only when EVERY gate is met. A real read-only
    probe ran: gateway reachable on `:18789` (an improvement over Phase 13), but
    the build is the stale `2026.2.3-1`, FDA unconfirmed, iMessage unverified,
    no recipient allowlist, no `phone-live` grant → **6 of 9 gates unmet ⇒
    DRY-RUN**. One `task-completed --live` send was exercised; it correctly
    stayed dry-run — message rendered, nothing transmitted, no iMessage sent.
    Outbound-only: no inbound reader, no reply parser, forbidden-key guard
    rejects inbound shapes and raw phone-number keys. A `PhoneLive` panel marks
    each attempt delivered/failed/dry-run/blocked honestly.
  - **27 — Neural-brain UI foundation:** `neural-brain.ts` + `NeuralBrain`
    component + design doc `43`. A read-only SVG graph — core, 8 tentacles, 2
    safety gates — derived deterministically from real payload counts. Every
    node carries a real/simulated capability ring; every edge flows only when
    its backing records exist (model-call & memory pulses, the Phase 24
    feedback loop, the approval/action gates). No fake live state, no action
    controls (asserted by a source test). Corrected a stale Phase 20 tag:
    `memory` is now `real` (Phase 22 shipped retrieval). The doc carries the
    information architecture + a 7-item visual roadmap for the deferred
    final-aesthetic phase. Foundation only — not overbuilt.

- **Real / mock / blocked status:**
  | Capability | Status |
  |---|---|
  | Council feedback capture + log (`pulse-council-run feedback`) | **REAL** — operator-invoked, advisory evidence |
  | Feedback search (direct + Phase 22 memory) | **REAL** — keyword + nomic-embed, cited |
  | Feedback → retry / approval / action | **BLOCKED** — by construction; nothing acts on `retryRecommended` |
  | Bounded live web-provider path (`pulse-web --live`) | **REAL** — implemented, tested, exercised; reached api.openai.com |
  | Successful advisory web response | **BLOCKED** — OpenAI account quota exhausted (HTTP 429); $0 cost |
  | Web mock path (default) | **MOCK** — deterministic, no network/key/cost |
  | Gemini / Grok live paths | **GATED** — registered, `liveEnabled:false` (one web rail, no fan-out) |
  | Phone live-readiness probe + gate matrix (`pulse-phone-live probe`) | **REAL** — read-only OpenClaw probe; gateway reachable on :18789 |
  | Outbound phone notification | **DRY-RUN** — 6 of 9 readiness gates unmet (stale build, no FDA, no allowlist); no iMessage sent |
  | Real iMessage delivery | **BLOCKED** — needs canonical OpenClaw build, FDA, recipient allowlist, `phone-live` grant (operator steps) |
  | Inbound phone control | **BLOCKED** — permanently out of scope; no reader, no reply parser |
  | Neural-brain UI foundation (graph + SVG panel) | **REAL** — read-only, derived from real payload counts; no fake state |
  | Neural-brain final aesthetic | **DEFERRED** — separate, separately-approved phase (7-item roadmap in doc 43) |
  | Action controls on the dashboard | **BLOCKED** — commandless observatory; no buttons, no dispatch (ever) |

- **Files:** per phase — a pure `lib/pulse/*.ts` module + test, an
  operator-invoked `scripts/pulse-*.mjs` CLI + parity test (24/25/26), a
  read-only `components/observer/*.tsx` panel, `observer.tsx` + `observer/page.tsx`
  + `observer-source.ts` wiring, and `docs/ai-os/pulseos/40–43`. Phase 24:
  `feedback.ts`. Phase 25: `web-provider.ts` + `pulse-web.mjs`. Phase 26:
  `phone-live.ts` + `pulse-phone-live.mjs`. Phase 27: `neural-brain.ts` +
  `NeuralBrain` (derives client-side — no payload change) + the corrected
  `neural-ui.ts` memory tag. Plus `codex-review-phases-24-27.md`.

- **Validation:** `npm test` 410 → **500 passing** (+90 across the 4 phases);
  `npm run build` clean each phase; `/observer` 200 each phase (every new panel
  renders); `gitnexus detect_changes` each phase — the risk heuristic reads HIGH
  from symbol *count* (editing inside `main()` / the Observer touches many local
  consts), but the actual blast radius is LOW and additive — confirmed by the
  upfront `gitnexus impact` runs: a new Observer-payload field + a new read-only
  panel per phase, no existing contract changed. Real proofs: feedback captured
  + searched + memory-indexed; one live OpenAI request reached the API (HTTP 429
  quota, $0); a real OpenClaw readiness probe ran (6/9 gates ⇒ dry-run); the
  brain graph derives 11 nodes / 15 edges from real counts.

- **Safety:** Per-phase Codex-reviewed plan. PulseOS web app calls no model and
  triggers no action — only operator-invoked CLIs do. Every record is
  append-only in git-ignored `.pulseos/`. No arbitrary shell, no inbound phone,
  no public exposure, no destructive op, no push.

- **STOP (carried forward):** autonomous council routing, retry loops/schedulers,
  inbound phone control, public exposure, destructive git/file actions, `git
  push`, dashboard-triggered execution, new controlled actions, multi-provider
  web fanout — each remains separately Codex- + Parth-gated.
