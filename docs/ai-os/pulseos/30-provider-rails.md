# PulseOS — AI Council Provider Rails

The registered provider rails of the PulseOS AI Council — the local Ollama
models and the env-driven web providers — with the role of each rail and the
routing matrix that sequences them.

- **Date:** 2026-05-18
- **Builds on:** `28-phase-14-ai-council-runtime.md` (the council runtime),
  `29-provider-credentials.md` (how the web keys are supplied).
- **Posture:** registration is **descriptive metadata only**. PulseOS records
  and displays council runs — it calls no model, runs no Ollama invocation, and
  makes no web API request. The registry exists so the Observer can state the
  posture plainly. A live model call stays Codex- and Parth-gated (the STOP
  LINE below).

---

## 1. What was registered

The completed local + web provider setup, audited from `ollama list` and the
`.env.local` env vars (presence only — no secret was read):

| Rail | Provider / model | Tier | Availability | Role |
|------|------------------|------|--------------|------|
| `qwen` | `qwen3-coder:30b` | tier-4-local | local-available | **Main local coding draft rail** |
| `qwen` | `qwen2.5-coder:14b` | tier-4-local | local-available | **Faster code helper** — quick edits |
| `deepseek` | `deepseek-r1:14b` | tier-4-local | local-available | **Reasoning / debug critic** |
| `gemma` | `gemma4:31b` | tier-4-local | local-available | **Stronger local synthesis / reasoning** |
| `gemma` | `gemma4:26b` | tier-4-local | local-available | **Summarizer / lightweight fallback** |
| `gptoss` | `gpt-oss:20b` | tier-4-local | local-available | **Local OpenAI-style reasoning / agent helper** |
| `nomic` | `nomic-embed-text` | tier-4-local | local-available | **Local embedding / memory-search rail** |
| `chatgpt` | OpenAI (`OPENAI_API_KEY`) | tier-3-web | env-configured | **Web strategy / synthesis rail** |
| `gemini` | Gemini (`GEMINI_API_KEY`) | tier-3-web | env-configured | **Deep research / large-context rail** |
| `grok` | xAI / Grok (`XAI_API_KEY`) | tier-3-web | env-configured | **Critic / trend / alternative-reasoning rail** |
| `glm` | GLM-5.2 (`GLM_API_KEY`) | tier-3-web | planned | **General reasoning / synthesis rail** — newly registered (2026-07-02), no key set yet |

**Availability terms** (`COUNCIL_RAIL_INFO` in `lib/pulse/council.ts`):

- `local-available` — an installed local Ollama model, verified by `ollama list`.
- `env-configured` — the provider's API key is set in the environment;
  configured, but PulseOS wires and authorizes **no live call**.
- `available` — a CLI/tool present and usable now (Codex, Claude, GitNexus,
  Obsidian).

The two new council rails added in this registration are `gptoss` and `nomic`,
taking `COUNCIL_RAILS` from 11 to 13. A fourteenth rail, `glm`, was added
2026-07-02 as a registered-but-not-yet-configured provider (see
`docs/ai-os/agent-roster.md` § Canonical agent priority order).

---

## 2. Routing matrix

`ROUTING_MATRIX` is **declarative metadata** — a taxonomy of the expected review
order. It is plain data; it dispatches nothing. The invariant: weaker / narrower
/ local models draft early; the stronger review agents (Claude, then Codex)
review last. **Claude + Codex review is the trust boundary** for anything that
could influence implementation.

| Task kind | Routing path |
|-----------|--------------|
| `coding` | Qwen3-Coder draft → Claude execute → Codex review |
| `quick-coding` | Qwen2.5-Coder draft → Claude verify |
| `debugging` | DeepSeek-R1 + GPT-OSS critique → Claude fix → Codex review |
| `synthesis` | Gemma4-31B + GPT-OSS draft → Claude / Codex review |
| `summarization` | Gemma4-26B draft → Claude cleanup |
| `research` | Gemini / OpenAI / Grok research → Claude / Codex review |
| `memory` | Nomic embeddings → Obsidian / PulseOS durable memory |
| `repo` | GitNexus impact → local-model draft → Claude execute → Codex review |
| `planning` | ChatGPT / Codex synthesis → Claude execute |

Notes:

- The council `ROUTING_MATRIX` keys rails by **family** (`qwen`, `gemma`, …).
  The model-level distinction — `qwen3-coder:30b` for `coding` vs
  `qwen2.5-coder:14b` for `quick-coding`, `gemma4:31b` for `synthesis` vs
  `gemma4:26b` for `summarization` — is the registration recorded in this doc
  and in `pulseos.config.json` → `providers.localLlm.models`.
- The `memory` route is the one path with **no Claude/Codex review step** — it
  is a retrieval lane (embed → search durable memory). It gathers context and
  influences nothing executable, so it carries no review gate.
- `coding`, `quick-coding`, `debugging`, `synthesis`, `repo` keep a local model
  early and the review agents last — the trust-boundary invariant holds.

---

## 3. How Claude / Codex review local + web output

Every local-model and web-provider turn is **advisory until reviewed**. The
review rule, per task type:

- **Local coding draft (`qwen`)** — Claude re-derives the change against the
  real repo (GitNexus impact first); never accept a draft's API names, file
  paths, or signatures without verifying them. Codex reviews the final diff.
- **Debug critique (`deepseek` / `gptoss`)** — treat the root-cause claim as a
  hypothesis. Claude confirms it against the actual code before applying a fix;
  reject invented mechanisms (see the DeepSeek hallucination in the Phase 13
  fixture). Codex reviews the fix.
- **Synthesis (`gemma` / `gptoss`)** — Claude and Codex both review reasoning
  output for unsupported leaps and missing constraints.
- **Summary (`gemma`)** — Claude verifies the summary against the source; a
  summary that drops a safety constraint is a `weak-pattern` failure.
- **Research (`gemini` / `openai` / `grok`)** — never present an unverified web
  claim as fact; Claude/Codex review the synthesis and require citations.
- **Embeddings (`nomic`)** — no text review applies; verify only that retrieved
  context is on-topic before priming a prompt with it.

When a local model is wrong, file a `LocalModelFeedback` record per
`docs/ai-os/local-llm-feedback/` — what it misunderstood, what context was
missing, whether it hallucinated, and the better pattern to prime next time.
`retryRecommended` is advisory; nothing acts on it.

---

## 4. Where the registration lives

| Surface | What it holds |
|---------|---------------|
| `lib/pulse/council.ts` | `COUNCIL_RAILS` (13), `COUNCIL_RAIL_INFO`, `COUNCIL_TASK_KINDS` (9), `ROUTING_MATRIX` |
| `scripts/pulse-council.mjs` | The CLI mirror — parity-tested against `council.ts` |
| `pulseos.config.json` | `providers` (incl. the local model registry) + `services.ollama.models` |
| `lib/agents.ts` | Dashboard agent cards — adds the `openai` env-checked provider |
| `docs/ai-os/local-llm-feedback/` | The local-model feedback loop + per-model notes |
| `docs/ai-os/agent-roster.md` | § Canonical agent priority order — top-level fallback priority (a different axis from the rail/task-kind tables above) |

---

## STOP LINE

This registration marks rails **configured / installed** — nothing more. Before
PulseOS or the AI Council runtime makes a **real** call — any web provider API
request, any local Ollama invocation, any autonomous routing, retry loop, or
scheduler — a **fresh Codex review + explicit Parth approval** is required (see
`28-phase-14-ai-council-runtime.md` §STOP LINE and
`29-provider-credentials.md` §STOP LINE). Until then: registered, not connected.
