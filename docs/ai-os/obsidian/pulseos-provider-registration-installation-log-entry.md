---
title: PulseOS — AI Council Provider Registration — Installation Log Entry
type: log-entry
created: 2026-05-18
tags: [ai-setup, pulseos, ai-council, installation-log, providers, ollama]
---

# PulseOS — AI Council Provider Registration — Installation Log Entry

> Draft for `06 - AI Setup/04 - Installation Log.md`. Apply to the vault
> manually — PulseOS never writes the vault.

## 2026-05-18 — AI Council provider rails registered

**What changed.** Registered the completed local + web provider setup into the
PulseOS AI Council. Descriptive metadata only — PulseOS still calls no model.

- **Local models (Ollama).** Seven models installed and verified via
  `ollama list`: `qwen3-coder:30b` (main coding draft), `qwen2.5-coder:14b`
  (faster code helper), `deepseek-r1:14b` (debug critic), `gemma4:31b` (local
  synthesis), `gemma4:26b` (summarizer / fallback), `gpt-oss:20b` (local
  reasoning / agent helper), `nomic-embed-text` (embeddings / memory search).
- **Web providers.** `OPENAI_API_KEY`, `GEMINI_API_KEY`, `XAI_API_KEY` are all
  set in `tools/dashboard/pulseos/.env.local` (git-ignored). Verified by
  **presence only** — no secret was read or printed. The three web rails are
  now `env-configured`; OpenAI is added as a dashboard provider card.
- **Council rails.** `COUNCIL_RAILS` went from 11 to 13 — added `gptoss` and
  `nomic`. `COUNCIL_TASK_KINDS` went from 6 to 9 — added `quick-coding`,
  `synthesis`, `memory`. The routing matrix was expanded to match.

**Why.** To make the local + web model capacity a registered, visible part of
the AI Council — which model owns which rail, and the routing order — without
granting any new capability. Registration is descriptive metadata; no model
call, no Ollama invocation, no web API request was wired or authorized.

**Routing matrix (registered).**

- coding → Qwen3-Coder → Claude → Codex
- quick-coding → Qwen2.5-Coder → Claude
- debugging → DeepSeek + GPT-OSS → Claude → Codex
- synthesis → Gemma4-31B + GPT-OSS → Claude / Codex
- summarization → Gemma4-26B → Claude
- research → Gemini / OpenAI / Grok → Claude / Codex review
- memory → Nomic embeddings → Obsidian / PulseOS memory
- repo → GitNexus → local-model draft → Claude → Codex

**Files touched.** Code: `lib/pulse/council.ts`, `scripts/pulse-council.mjs`,
`lib/agents.ts`, `app/api/status/route.ts`, `pulseos.config.json`, the two
council test files, `tools/dashboard/pulseos/README.md`. Docs: new
`docs/ai-os/pulseos/30-provider-rails.md`; updated `01-architecture.md`,
`04-agent-rails.md`, `28-phase-14-...md`, `29-provider-credentials.md`, the
pulseos docs `README.md`; new `docs/ai-os/local-llm-feedback/2026-05-18-
provider-registration.md`; updated the local-llm-feedback `README.md`,
`feedback-template.md`, and `2026-05-18-environment-audit.md`.

**Architecture note.** `docs/ai-os/pulseos/01-architecture.md` now references
`30-provider-rails.md` as the provider-rail registry; the safety model in §5
is unchanged — PulseOS observes, it does not act.

**Verification.** GitNexus impact on `ROUTING_MATRIX` / `COUNCIL_RAILS` was
LOW (additive declarative metadata, 0 direct breakage). `npm test` and
`npm run build` — see the commit. No secrets committed; `.env.local` stays
git-ignored.

**Risk.** Low — additive, read-only, declarative. No model call, no Ollama
invocation, no web request, no executor, no autonomous loop.

**Follow-ups.** Nothing pushed — the commit is local. Any real web API call or
local Ollama invocation from PulseOS stays Parth-gated behind a fresh Codex
review (the STOP LINE in `30-provider-rails.md`).
