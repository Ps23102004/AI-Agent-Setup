# PulseOS Rails

A **rail** is a scoped lane of the workflow — the 47-Pulse "Agent Rail" idea.
Each rail owns a fixed job and a fixed set of tools. Work moves *along* rails;
a rail never does another rail's job. This is what keeps the orchestration
legible: you always know which lane a task is in.

> **Codex review boundary:** PulseOS **observes** rails — it does not invoke
> them. Claude, Codex, and the validation tools are *external actors* whose
> events PulseOS renders. PulseOS never starts a rail's work.

## Rail map

| Rail | Owns | Tools | PulseOS phase | Forbidden |
|------|------|-------|---------------|-----------|
| **Codex** | Planning + the review gate | Codex CLI (`gpt-5.5`) | observed P1 | Executing code; being simulated |
| **Claude** | Execution / operator | Claude Code | observed P1 | Acting outside task scope; self-approval |
| **GitNexus** | Code graph, blast radius, change scope | GitNexus MCP / CLI | collector P2 | Editing code |
| **Research** | Research, critique, second opinions | OpenAI, Gemini, Grok — env-configured | deferred → P3 | Presenting unverified claims as fact |
| **Local LLM** | Advisory drafts / fallback | 7 Ollama models — Qwen ×2, DeepSeek-R1, Gemma4 ×2, GPT-OSS, Nomic-embed | deferred → P3 | Approving production changes; acting |
| **Memory** | Durable logging + indexing | Obsidian, `obsidian-mind` RAG | metadata P1 / collector P2 | Auto-writing the vault |
| **Phone** | Report progress; capture replies | OpenClaw / iMessage | mock P1 → live P3 | Spamming; triggering actions on reply |
| **Dashboard** | Visualize state | PulseOS `:4317` + embedded PulseCore graph | P1 | Mutating Hub state; action buttons |
| **Validation** | Tests, Docker, GitHub checks | repo test runners, Docker, `gh` | observed P1 / collector P2 | Running checks *from the UI* |

"Observed P1" = the rail appears as a node and its events show in the feed,
fed by **fixture data** in P1. "Collector P2" = a real read-only collector
feeds its events. "Deferred → P3" = not wired until its gate clears.

## Rail detail

### Codex rail — plan + review gate
The Tier-1 gate. A task enters `reviewing` status when it is on this rail.
Codex plans risky/complex work and reviews diffs before commit. PulseOS shows
`codex.plan.ready` and review-verdict events; it never runs Codex itself.
Claude must run the real Codex CLI — never role-play it.

### Claude rail — execution / operator
The only rail that edits files, and only within explicit task scope, after the
Codex gate for risky work. PulseOS shows `claude.execution.started` and
`file.touched` events. PulseOS does not invoke Claude.

### GitNexus rail — code graph
Runs `gitnexus_impact` before edits and `detect_changes` before commits.
Emits `gitnexus.analysis` events with blast-radius/risk. In P2 a read-only
collector reads GitNexus output; in P1 these events are fixtures.

### Research rail — OpenAI / Gemini / Grok *(deferred → P3)*
Research, doc lookups, aggressive critique. The three web providers are
**env-configured** as of 2026-05-18 (`OPENAI_API_KEY` / `GEMINI_API_KEY` /
`XAI_API_KEY` set — see `30-provider-rails.md`), but PulseOS observing them is
still deferred: wiring a live API call adds external-provider complexity with
no value to the first observability proof (Codex review §2), and stays gated.

### Local LLM rail — Qwen / DeepSeek / Gemma / GPT-OSS / Nomic *(deferred → P3)*
Advisory local inference via Ollama (loopback-only). Seven models are installed
and registered (`30-provider-rails.md`): `qwen3-coder:30b` + `qwen2.5-coder:14b`
(coding), `deepseek-r1:14b` (debug critic), `gemma4:31b` + `gemma4:26b`
(synthesis / summary), `gpt-oss:20b` (local reasoning), `nomic-embed-text`
(embeddings). Output is always advisory — it never approves production changes.
PulseOS observing the rail is deferred for the same reason as Research.

### Memory rail — Obsidian
Durable world model. Tasks carry an `obsidian_note` link (read-only metadata in
P1). In P2 a collector reads recent-note metadata. The Memory rail never
auto-writes the vault — the operator applies drafts (per AI OS rules).

### Phone rail — OpenClaw / iMessage *(mock P1 → live P3)*
Reports progress to Parth's phone and captures replies. **P1: mock events
only.** Live notify is P3; approve-by-text that triggers anything is Phase 6.
Full spec: `07-phone-reporting.md`.

### Dashboard rail — PulseOS
The single host dashboard (`:4317`) with the embedded PulseCore graph. Renders
Hub state; never mutates it; has no action controls.

### Validation rail — tests / Docker / GitHub
Test, build, and CI results. Emits `test.started` / `test.passed` /
`test.failed`. In P1 these come from a static JSONL log; in P2 a read-only
collector tails real test output. PulseOS never *runs* a check — running tests
stays on the Claude rail, operator-invoked.

## Why rails, not free-for-all

A rail is a contract: a tool with a job and a boundary. The "simplified brain"
works because signals travel known pathways. Without rails the graph is just
noise and any node could plausibly do anything — which is exactly the
ambiguity the safety model exists to remove.
