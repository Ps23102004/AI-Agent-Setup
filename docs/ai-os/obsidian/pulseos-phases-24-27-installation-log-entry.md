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
    A read-only `FeedbackPanel` displays it. *(Phase 25–27 entries appended
    below as each is built.)*

- **Real / mock / blocked status:**
  | Capability | Status |
  |---|---|
  | Council feedback capture + log (`pulse-council-run feedback`) | **REAL** — operator-invoked, advisory evidence |
  | Feedback search (direct + Phase 22 memory) | **REAL** — keyword + nomic-embed, cited |
  | Feedback → retry / approval / action | **BLOCKED** — by construction; nothing acts on `retryRecommended` |
  | Live web-provider call (Phase 25) | *(pending — see appended entry)* |
  | Real outbound phone notification (Phase 26) | *(pending — see appended entry)* |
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
