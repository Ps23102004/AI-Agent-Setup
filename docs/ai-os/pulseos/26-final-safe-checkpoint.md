# PulseOS — Final Safe Checkpoint & Readiness Review

The **readiness review** companion to the Phase 1–12 checkpoint
(`25-phase-1-12-checkpoint.md`). Where `25` records *what was built*, this doc
answers the honest question — **what actually works, what is mock, what is
blocked, and what the real next phase is.** It is the grounding doc for
deciding whether to push and where to go next.

- **Date:** 2026-05-18
- **State:** Phases 1–12 complete · 154 tests passing · `next build` clean ·
  `/observer` serves HTTP 200
- **Branch:** `main` — 27 commits ahead of `origin/main`, **unpushed**
- **Posture:** read-only / advisory observatory + a bounded, human-gated,
  **no-op-only** safe action prototype.

---

## 1. Architecture summary

PulseOS is the **Pulse** layer of the AI OS — the live dashboard. It is a
Next.js app (`tools/dashboard/pulseos`, `:4317/observer`) that *reads* the
state of the workflow and *displays* it. Four manual operator CLIs
(`pulse-emit`, `pulse-notify`, `pulse-approval`, `pulse-action`) are the only
writers; each is path-bounded to the git-ignored `.pulseos/` directory. The
dashboard itself writes nothing and runs nothing.

```
Codex ── Claude ── GitNexus ── Obsidian ── local LLMs        (the AI workflow)
   │        │         │           │            │
   └────────┴─────────┴───── manual telemetry ──┘
                        │  (pulse-emit / pulse-approval / pulse-action)
                        ▼
              .pulseos/*.jsonl  (local, git-ignored)
                        │  read-only fold
                        ▼
          PulseOS Observer  ──  GET /api/observer  ──  /observer UI
```

## 2. Readiness review — against the AI workflow

How each AI-workflow element is integrated into PulseOS today:

| Element | Integration | Status |
|---------|-------------|--------|
| **Codex** | The `codex` rail + events + strand steps are displayed. Codex is the **real** planner/reviewer gate for every PulseOS phase (real `codex` CLI, not simulated). PulseOS shows Codex activity; it does not call Codex. | ✅ Complete (observability) |
| **Claude** | The `claude` rail + execution events are displayed. Claude is the operator that builds PulseOS. | ✅ Complete (observability) |
| **GitNexus** | The `gitnexus` rail + a real one-shot index-freshness signal. GitNexus is used live for impact / detect-changes during development. | ✅ Complete (observability + a real signal) |
| **Obsidian** | The `memory` rail + the memory-links panel (logging-discipline status) + a vault-reachable liveness probe. Vault writes stay **operator-applied** — PulseOS never writes the vault. | ✅ Complete (read-only); vault writes deliberately manual |
| **Local LLMs (Ollama)** | The `local-llm` advisory rail + an Ollama API liveness probe. Advisory-only display; PulseOS never calls Ollama. | ✅ Complete (advisory observability) |
| **Pulse dashboard** | The Observer — node graph, event feed, session ledger, signals, memory links, advisory feed, notification readiness, approval queue, action results, strand checklist, rail audit. | ✅ Complete (read-only) |
| **Approval layer** | Phase 10 — a real local append-only capture ledger; `pulse-approval` CLI; read-only queue panel. Captures intent; **never releases work.** | 🟡 Active — capture only |
| **Notification readiness** | Phase 9 — `NotificationRecord` model, a mock notifier (`dryRun` only), `pulse-notify` dry-run CLI, readiness panel. | 🟠 Mock only — no real send |
| **Action layer** | Phases 11–12 — gateway design + a prototype executor for **three no-op demo actions**, gated on an approved approval. | 🟠 Prototype — no-op only |

## 3. What is truly complete (real, working — not mock)

- **The read-only Observer** (Phases 1–8) — real event ingestion from the local
  log, real one-shot liveness probes, real infrastructure signals, real derived
  views (session ledger, memory links, advisory feed).
- **The `pulse-emit` telemetry pipeline** — real: validated, append-only,
  bounded, git-ignored.
- **The four operator CLIs** — `pulse-emit`, `pulse-notify`, `pulse-approval`,
  `pulse-action` — real, working, path-bounded tools.
- **The approval capture ledger** (Phase 10) — real: it genuinely persists and
  folds approval intents from an append-only JSONL ledger.
- **The action gateway *executor*** (Phase 12) — real, pure, fully gated
  control flow (shape → allowlist → approval → handler).
- **The Codex review gate** — real: every phase was gated by the real Codex CLI.
- **154 automated tests + a clean production build.**

## 4. What is mock / demo only

- **Notification *sending*** — the notifier is a **mock**: it renders the text
  it *would* send and transmits nothing. There is no channel, no OpenClaw, no
  network. (Phase 9.)
- **The three demo actions** — `emit_event` (dry-run-validate, appends
  nothing), `dry_run_notification_preview` (renders, sends nothing),
  `record_mock_decision` (describes, writes nothing). They are **no-ops**: each
  produces a description and has no real effect. (Phase 12.)
- **The action gateway as a "control plane"** — it is a *prototype shape*, not
  a production gateway: no runtime identity proof, no runtime kill switch, no
  scope-token system. (Phase 11 specified these as open decisions.)

## 5. What is blocked (Parth-gated — needs a fresh Codex review)

- Real outbound phone / iMessage / OpenClaw send.
- Any inbound channel — phone reply, remote command, reply-to-execute.
- Any action class beyond the three no-op demo actions; any non-no-op action.
- A real Action Gateway runtime — identity proof, kill switch, scope tokens.
- Arbitrary shell / `exec` / `spawn` / PTY; git write/push; browser automation.
- Any dashboard button that runs a command; any `POST`/`PUT`/`DELETE` route.
- Any daemon, watcher, scheduler, WebSocket-trigger, or autonomous loop.
- Any `PulseEvent` 15-type schema change. Public exposure. Pushing to GitHub.

## 6. Future architecture (beyond this checkpoint)

- **The real Action Gateway** — build the Phase 11 open decisions for real:
  runtime operator-identity proof, an audit log with a retention policy, a
  runtime kill switch, scope tokens. This is the AI-OS **Phase-6 Action-Layer
  Safety Model**.
- **The first real (non-no-op) action class** — chosen to be non-destructive,
  reversible, dry-runnable, and fully audited.
- **Real notification delivery** — wire the mock notifier to OpenClaw/iMessage,
  outbound-only, after the `07-phone-reporting.md` setup checklist clears.
- **RuFlo / Octogent integration** — currently one-shot signals only; a deeper
  integration is future work.

## 7. Next real implementation path

The honest next engineering phase is **not** more PulseOS panels — the
observatory is complete. It is one of two deliberate, gated tracks:

1. **Harden the prototype into a real gateway (recommended first).** Take the
   Phase 11 open decisions — identity, audit retention, kill switch, scope
   tokens — and implement them as runtime artefacts, *still with no real action
   class*. This makes the control plane real and auditable before any real
   action exists. Needs a fresh Codex review + Parth sign-off.
2. **Real notification delivery (Phase 9 → live).** Clear the OpenClaw/iMessage
   setup checklist (`07-phone-reporting.md`), then wire the mock notifier to a
   real **outbound-only** channel. Still no inbound. Needs Parth approval +
   a fresh Codex review.

Either is a separate, explicitly-gated decision. Until one is chosen, PulseOS
holds at this checkpoint.

## 8. Safety boundaries (binding)

PulseOS must not gain, without an explicit Parth decision and a fresh Codex
review: real phone messaging, inbound control, browser automation, arbitrary
shell execution, autonomous loops, public exposure, a destructive action
runtime, dashboard action buttons, new event types, or a push to GitHub. The
dashboard stays read-only; the only writers stay the manual CLIs; the action
surface stays allowlist-only, human-gated, and no-op-only.

## 9. Demo instructions

From `tools/dashboard/pulseos/`:

```bash
npm test          # → 154 passing
npm run build     # → clean
npm run dev       # → http://localhost:4317/observer

npm run emit  -- '<event-json>'                       # Phase 3 — telemetry
npm run notify                                        # Phase 9 — dry-run preview
npm run approval -- create --task t --action emit_event --summary s --risk low
npm run approval -- decide  --id <appr-id> --status approved --by parth
npm run action  -- run --task t --approval <appr-id> --action emit_event --params '{}'
npm run action  -- list
```

All `.pulseos/*.jsonl` logs are git-ignored, local, and disposable.

## 10. Rollback guidance

- **One phase** — `git revert <sha>` (each phase is additive; see
  `25-phase-1-12-checkpoint.md` §8 for per-phase SHAs).
- **To a boundary** — `git reset --hard <sha>` to a phase tip (destructive to
  later commits — confirm first).
- **Runtime state only** — `rm -f .pulseos/*.jsonl` (git-ignored, disposable;
  the Observer falls back to fixtures).
- **Nothing is pushed** — every rollback is local; no force-push is needed.
- **After any rollback** — `npm test && npm run build`, then `npx gitnexus
  analyze`.

## 11. Verdict

PulseOS is at a **clean, verified, safe checkpoint**. Everything built is
either genuinely complete (the observatory, the capture ledger, the gated
executor) or honestly labelled mock/prototype (notification send, the demo
actions). Nothing dangerous is present or reachable. The work is **safe to
push** when Parth chooses; the **next real phase** is hardening the prototype
gateway into a real, audited control plane — a separate, gated decision.
