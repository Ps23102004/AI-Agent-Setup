# Obsidian draft — Installation Log entry: PulseOS Phases 15–23

Paste-ready entry for `06 - AI Setup/04 - Installation Log.md` (newest on top).
This is the in-repo draft; the same entry was appended to the vault log.

---

### 2026-05-18 — PulseOS Phases 15–23: real model rails, council runtime, controlled actions, neural UI, supervised demo

- **Work:** Built Phases 15–23 of PulseOS in one supervised run, under a real Codex CLI review gate (`codex-review-phases-15-23.md`, gpt-5.5, verdict: approved phased roadmap). Crossed the Phase 14 "no model calls" STOP LINE — but only for **local Ollama models**, only through **bounded adapters**, and only from **operator-invoked CLIs**. The PulseOS web app still calls no model and triggers no action.
- **Behaviour (per phase):**
  - **15 — Real model invocation:** `model-adapter.ts` + `pulse-model` CLI — real local Ollama calls, bounded (tiny-prompt budget, output cap, token cap, timeout, secret redaction). Output is an advisory `ModelInvocation` record; never an approval/action.
  - **16 — Council runtime:** `council-runtime.ts` + `pulse-council-run` — a real executor that walks the routing matrix, invokes the local-auto rails, and assembles an **in-progress** `CouncilRun`. Never finalizes (the Claude+Codex gate stays with the operator); never auto-dispatches Claude/Codex; never calls a web rail.
  - **17 — Phone notifications:** `phone-dispatch.ts` + `pulse-phone` — outbound-only, **dry-run by construction** (`delivered` is literal `false`); 5-event allowlist; a real read-only OpenClaw probe; zero inbound surface.
  - **18 — Approval bridge:** `approval-bridge.ts` + `pulse-approval-grant` — `ApprovalGrant` hardens an approval with operator identity, scope, expiry, target, risk, and a **tamper-evident hash chain**. A grant records authority; it executes nothing.
  - **19 — Controlled actions:** `controlled-actions.ts` + `pulse-control` — the first **real** controlled actions: a 5-action allowlist (git-status, npm-test, npm-build, gitnexus-analyze, pulse-emit), all non-destructive, run via `execFile` (no shell). Gated by allowlist → kill switch → `--execute` → active approval grant. Full audit log.
  - **20 — Neural UI + Octogent:** `octogent.ts`/`neural-ui.ts` + panels — reads the **real** already-running Octogent API (`127.0.0.1:8787`), 8 tentacles marked real/simulated, model rails, kill-switch state on the safety rail. Commandless observatory.
  - **21 — Browser layer:** `browser-plan.ts` + `pulse-browser-plan` — planning only; a `BrowserPlan` proposes ONE read-only action; login/submit/purchase are not representable; no browser is opened.
  - **22 — Memory intelligence:** `memory.ts` + `pulse-memory` — a retrieval index over repo-local knowledge (docs, council runs, model feedback), embedded with the local `nomic-embed-text` rail; cited results; secrets-guarded; no vault dump.
  - **23 — Supervised demo:** `demo.ts` + `pulse-demo` — one 12-step end-to-end walkthrough; ran all 12 steps (real qwen call, live Octogent read, cited retrieval, dry-run notification, recorded grant, dry-run action). No push.
- **Real / mock / blocked status:**
  | Capability | Status |
  |---|---|
  | Local Ollama model invocation (qwen/deepseek/gemma/gpt-oss) | **REAL** — bounded, advisory |
  | nomic-embed-text memory embeddings | **REAL** — local, repo-local sources |
  | Council runtime executor | **REAL** — local rails invoked; produces in-progress runs |
  | Octogent integration | **REAL** — read-only API probe (`127.0.0.1:8787`) |
  | Controlled actions (5-action allowlist) | **REAL** — gated, audited, non-destructive |
  | Codex review | **REAL** — Codex CLI gpt-5.5 |
  | Phone notifications | **DRY-RUN** — outbound-only, `delivered: false` (OpenClaw gates unmet) |
  | Web provider rails (OpenAI/Gemini/Grok) | **BLOCKED** — env-configured, no live call (gated) |
  | Claude/Codex council steps | **OPERATOR** — recorded `pending`, never auto-dispatched |
  | Browser execution | **BLOCKED** — planning/spec only |
  | Memory writeback to Obsidian vault | **BLOCKED** — retrieval only, no write |
- **Files:** 9 phases × (pure `lib/pulse/*.ts` module + test, `scripts/pulse-*.mjs` CLI + parity test, `components/observer/*.tsx` panel) + `lib/server/octogent.ts` + `observer-source.ts` wiring + `docs/ai-os/pulseos/31–39` + `codex-review-phases-15-23.md`. ~40 new files.
- **Validation:** `npm test` 215 → **410 passing** (+195); `npm run build` clean each phase; `/observer` 200 each phase; `gitnexus detect_changes` each phase (HIGH = expected Observer-payload hub fan-out; changes additive). Real proofs: qwen call 8.7 s; council run executed; OpenClaw probed; 2 approval grants chained + verified; `git status` controlled action ran (exit 0); kill switch blocked a run; 488-chunk memory index embedded; 12-step demo ran.
- **Commits:** `a6b4cab` (codex review) + `4f618f7` `77fd710` `f7640c7` `c2d72ff` `c554f44` `84f004e` `5596a9a` `6493b3c` `0ad5c7d` (phases 15–23) — on `main`, **not pushed**.
- **Safety:** Per-phase Codex-reviewed plan. PulseOS web app calls no model and triggers no action — only operator-invoked CLIs do. Every record is append-only in git-ignored `.pulseos/`. Forbidden-key guards, no arbitrary shell, no inbound phone, no public exposure, no destructive op, no push.
- **STOP:** Web provider API calls, autonomous loops/schedulers, browser execution, Obsidian writeback, allowlist expansion, real phone send, and any push each remain separately Codex- + Parth-gated.
