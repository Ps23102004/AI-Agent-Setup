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
    each attempt delivered/failed/dry-run/blocked honestly. *(Phase 27 entry
    appended below.)*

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
  | Neural-brain UI (Phase 27) | *(pending — see appended entry)* |

- **Files (Phase 24):** `lib/pulse/feedback.ts` (+ `feedback.test.ts`),
  `scripts/pulse-council-run.mjs` (+ feedback subcommands & parity tests),
  `scripts/pulse-memory.mjs` (feedback indexing), `lib/server/observer-source.ts`
  (payload field), `components/observer/feedback-panel.tsx`, `observer.tsx` +
  `observer/page.tsx` wiring, `docs/ai-os/pulseos/40-phase-24-council-feedback.md`,
  `codex-review-phases-24-27.md`.

- **Validation (Phase 24):** `npm test` 410 → **436 passing** (+26);
  `npm run build` clean; `/observer` 200 (FeedbackPanel renders);
  `gitnexus detect_changes` — risk heuristic HIGH from symbol *count* (editing
  inside `main()` touches every local const), actual blast radius LOW and
  additive (confirmed by upfront `gitnexus impact` — Observer payload + new
  read-only panel only; no existing contract changed).

- **Safety:** Per-phase Codex-reviewed plan. PulseOS web app calls no model and
  triggers no action — only operator-invoked CLIs do. Every record is
  append-only in git-ignored `.pulseos/`. No arbitrary shell, no inbound phone,
  no public exposure, no destructive op, no push.

- **STOP (carried forward):** autonomous council routing, retry loops/schedulers,
  inbound phone control, public exposure, destructive git/file actions, `git
  push`, dashboard-triggered execution, new controlled actions, multi-provider
  web fanout — each remains separately Codex- + Parth-gated.
