# Local + Web Provider Registration — 2026-05-18

Supersedes `2026-05-18-environment-audit.md`. Records the full local-model and
web-provider capacity registered into the PulseOS AI Council, what each rail is
good for, what to watch for, and how Claude / Codex review its output.

Source of truth for the registry: `lib/pulse/council.ts` (`COUNCIL_RAIL_INFO`,
`ROUTING_MATRIX`) and `docs/ai-os/pulseos/30-provider-rails.md`.

> The feedback loop is **advisory only**. PulseOS calls no model. A feedback
> record is a note for a human; nothing retries automatically. See `README.md`.

## Local models (Ollama) — verified by `ollama list`

| Model | Council rail | Good for | Watch for |
|-------|--------------|----------|-----------|
| `qwen3-coder:30b` | `qwen` | Main coding draft — multi-file changes, refactors, new modules. | Invented APIs / file paths; drift from repo conventions; missing edge cases. |
| `qwen2.5-coder:14b` | `qwen` | Faster, smaller code edits — the `quick-coding` rail. | Shallower reasoning than 30B; weaker on cross-file impact. |
| `deepseek-r1:14b` | `deepseek` | Debug critique, root-cause reasoning, step-by-step analysis. | Hallucinated mechanisms — a plausible-sounding cause that is not in the code. |
| `gemma4:31b` | `gemma` | Stronger local synthesis / reasoning — the `synthesis` rail. | Unsupported reasoning leaps; over-confident conclusions. |
| `gemma4:26b` | `gemma` | Summarization + lightweight fallback — the `summarization` rail. | Dropping a constraint or caveat from the source while summarizing. |
| `gpt-oss:20b` | `gptoss` | Local OpenAI-style reasoning / agent helper; debug + synthesis alt. | General-purpose, not code-specialized — verify code output against the repo. |
| `nomic-embed-text` | `nomic` | Local embeddings for PulseOS / Obsidian memory search. | Off-topic retrieval; not a text generator — no prose to review. |

## Web providers — env-configured (`OPENAI_API_KEY` / `GEMINI_API_KEY` / `XAI_API_KEY`)

| Provider | Council rail | Good for | Watch for |
|----------|--------------|----------|-----------|
| OpenAI / ChatGPT | `chatgpt` | Web strategy, synthesis, clean final prompts. | Unverified claims stated as fact. |
| Gemini | `gemini` | Deep research, large-context / long-document work. | Stale or uncited sources. |
| xAI / Grok | `grok` | Aggressive critique, trend / social research, alt reasoning. | Confident but unsourced assertions. |

The web rails are **configured, not connected** — PulseOS makes no live call. A
real API request stays Codex- and Parth-gated (`30-provider-rails.md` STOP LINE).

## How Claude / Codex review provider output

Every local-model and web-provider turn is **advisory until reviewed**:

1. **Code drafts (`qwen`, `gptoss`)** — Claude runs GitNexus impact first, then
   re-derives the change against the real repo. Never accept a draft's API
   names, signatures, or file paths unverified. Codex reviews the final diff.
2. **Debug critique (`deepseek`, `gptoss`)** — treat the root cause as a
   hypothesis; confirm it against the actual code before applying any fix.
3. **Synthesis / summary (`gemma`)** — verify against the source; a dropped
   safety constraint is a `weak-pattern` failure, not a style nit.
4. **Research (`chatgpt`, `gemini`, `grok`)** — require citations; never pass
   an unverified web claim through as fact.
5. **Embeddings (`nomic`)** — no prose review; check only that retrieved
   context is on-topic before priming a prompt with it.

## How to write feedback when a model is wrong

When Claude / Codex review finds a local-model turn weak (`verdict` was
`rejected` or `improved`, not `accepted`), file a `feedback-template.md` entry
in this directory, dated. Answer the four questions:

1. **What did the model misunderstand?** — the actual gap, not a symptom.
2. **What context was missing?** — the file, rule, or constraint it never saw.
3. **Did it invent facts / files / APIs / capabilities?** — yes/no and what.
4. **Was the reasoning pattern weak?** — and would a retry help, with what
   added context? Record that as `betterPattern`.

Tag the weakness: `wrong`, `missing-context`, `hallucination`, `weak-pattern`.
Set `retryRecommended` honestly — it is an **advisory flag**; nothing acts on
it. Then mirror the lesson into the Obsidian council log so the next session is
primed. That is the loop: weak output → recorded lesson → better context next
time. It is human-driven; nothing retries automatically.

## Note on this session

No feedback entries were recorded during the registration: **PulseOS does not
call local models** — it records runs the operator performed. No local model
was invoked in this session, so there is no real weak-output feedback to file.
The 3 fixture council runs (`lib/pulse/fixtures/council-runs.json`) are demo
data, labelled as such.
