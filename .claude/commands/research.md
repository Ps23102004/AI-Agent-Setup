---
description: Run the research workflow on a topic, ending in a curated note
argument-hint: [topic or question]
---

Research: $ARGUMENTS

## Routing
Research default chain: **ChatGPT → Gemini → (Grok) → ChatGPT synth → Claude
log → Codex review**. Gemini leads (docs, web, video, large context); Grok
covers social / X / trend angles; ChatGPT synthesizes.

## Steps
1. **Frame** — restate the question and what a good answer needs.
2. **Gather** — investigate with the tools available (web search/fetch, local
   docs, `ai-models search` for prior vault knowledge). Note sources.
3. **Critique** — challenge assumptions and surface edge cases (Grok role).
4. **Synthesize** — one clear, sourced answer with confidence and open questions.
5. **Capture** — offer to ingest the result into the vault via `/ingest` so the
   knowledge persists.

Detailed contract: `prompts/` research guidance. Cite sources; flag anything
uncertain rather than asserting it.
