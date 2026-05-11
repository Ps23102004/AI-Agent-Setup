# AI Council — Runtime Sandbox

Project-local sandbox for the AI Council *runtime* layer. **No global installs.** **No API keys committed.** **Helix repos are out of scope.**

Status: **Not installed.** This directory currently holds the plan, the env template, and the install proposal. Code lands only after the install option is approved.

---

## What this is

The AI Council, as defined in `AI Setup/05 - AI Council Workflow.md`, is currently an **in-thread role pattern** — Claude Code plays Codex/ChatGPT/Gemini/Grok roles inside a single conversation.

This sandbox is the **runtime upgrade**: a small local service that actually calls each model (or routes through one provider), collects independent positions, and returns a structured decision record that Claude logs to Obsidian.

It is the bridge between the current "role-in-prompt" council and the future RuFlo / Octogent / Pulse stack.

---

## Roles (final, do not redefine)

| Role        | Model in council             | Purpose                                              |
| ----------- | ---------------------------- | ---------------------------------------------------- |
| **ChatGPT** | `openai/gpt-5.1` (or 5.x)    | Prompter / synthesizer / workflow writer             |
| **Codex**   | `openai/gpt-5-codex` or 5.x  | Planner / manager / reviewer                         |
| **Claude**  | `anthropic/claude-sonnet-4.6`| Operator / coder / writer / executor (chair)         |
| **Gemini**  | `google/gemini-3-pro`        | Researcher + coding researcher                       |
| **Grok**    | `xai/grok-4`                 | Critic + social/X/Instagram + math/physics helper    |

Source of truth for roles: `AI Setup/03 - Agent Roles.md`. Do not duplicate role definitions here — only the runtime wiring belongs in this sandbox.

---

## Three approaches surveyed

| Option | What it is | Pros | Cons |
| --- | --- | --- | --- |
| **A. karpathy/llm-council** | FastAPI + React local app. Submits a query to all members, peer-ranks, chairman synthesizes. Routes via **OpenRouter** only. | Ready-made UI; matches the council pattern almost exactly; one API key. | "Saturday hack", unmaintained; React + Vite dev server; OpenRouter-only; pulls a frontend stack we do not need. |
| **B. OpenRouter-based council (custom, minimal)** | A ~200-line Python CLI in this sandbox that calls OpenRouter for each role and returns a structured JSON decision record. | One key, one HTTP client; no frontend; fits Claude Code's stdout-driven flow; cheapest to maintain. | Adds an OpenRouter dependency (router fees on top of model cost); single point of failure if OpenRouter is down. |
| **C. Direct-provider council** | Same CLI as B, but each role hits its native provider (OpenAI, Anthropic, Google, xAI). | No middleman; native rate limits / billing; works even if OpenRouter has issues. | Four keys to manage; four SDKs (or four `httpx` clients); harder to swap models. |
| **D. Local / manual fallback** | Pure JSON prompt-routing template. Claude prints role-specific prompts; user pastes them into each model's chat UI; results return as JSON. | Zero install. Zero keys. Works today. | Manual. Slow. Not automatable. |

**Recommended default:** **Option B (OpenRouter, custom minimal CLI)** with **Option D as the always-available fallback**. Option C can be added later if any single role needs a provider feature OpenRouter does not expose.

---

## Why not start with karpathy/llm-council

- It ships a React frontend we don't want.
- It's marked unmaintained by the author.
- Its protocol (initial → peer-review → chairman) is reproducible in ~150 lines of Python that match our role contracts exactly.
- Reading its `backend/config.py` is still useful — we can mirror its prompt structure without inheriting its stack.

If you'd rather start there, see "Alternative install commands" below.

---

## Safety rules (binding)

1. **No global installs.** Everything lives under this directory in a project-local `.venv/`.
2. **No keys in this directory.** `.env` is gitignored; only `.env.example` is committed. Real keys live in `~/.config/ai-council/env` or the macOS keychain.
3. **No Helix exposure.** The runtime never receives Helix repo content as context. Helix work goes through its own `CLAUDE.md` and never touches this sandbox.
4. **No commits of model output that contains secrets, paths inside Helix, or third-party data we haven't been authorized to redistribute.**
5. **Codex review still gates installs.** This README proposes commands; it does not run them.

---

## Layout (after install, not yet present)

```
~/AI-Agent-Setup/tools/ai-council/
├── README.md           ← this file
├── .env.example        ← key template (committed)
├── .env                ← real keys (gitignored, NOT created yet)
├── .gitignore          ← created at install time
├── council.py          ← CLI entry point (Option B/C)
├── prompts/            ← role prompts mirroring AI Setup/03 - Agent Roles.md
├── runs/               ← per-invocation JSON records (gitignored)
└── .venv/              ← project-local venv (gitignored)
```

---

## Proposed install — Option B (recommended, OpenRouter)

> **Do not run yet.** Copy/paste only after the plan in `AI Setup/09 - AI Council Runtime Plan.md` is approved.

```bash
cd ~/AI-Agent-Setup/tools/ai-council
python3 -m venv .venv
./.venv/bin/pip install --upgrade pip
./.venv/bin/pip install httpx pydantic python-dotenv typer rich
printf "%s\n" ".env" ".venv/" "runs/" "__pycache__/" > .gitignore
cp .env.example .env   # then fill in OPENROUTER_API_KEY
```

Verification (post-install, also not run yet):
```bash
./.venv/bin/python -c "import httpx, pydantic, dotenv, typer, rich; print('ok')"
./.venv/bin/python council.py --dry-run "test question"
```

Reversal:
```bash
rm -rf ~/AI-Agent-Setup/tools/ai-council/.venv
```

---

## Alternative install — Option A (karpathy/llm-council, only if you want the UI)

```bash
cd ~/AI-Agent-Setup/tools/ai-council
git clone https://github.com/karpathy/llm-council.git upstream
# Inspect upstream/backend/config.py before going further.
# Backend: uv sync (project-local)
# Frontend: npm install (project-local under upstream/frontend/)
```

Not recommended for now — see comparison above.

---

## Alternative — Option D (manual fallback)

No install. Used when no keys are available, or when the user wants a paper trail before granting API access.

Claude generates a `runs/<timestamp>.prompts.json` with one prompt per role. The user pastes each into the matching model's chat UI and saves replies back to `runs/<timestamp>.replies.json`. Claude then synthesizes the decision record.

This mode is always available and is the **default fallback** if `.env` is missing or empty.

---

## How Claude invokes this sandbox

Defined in:
- Workflow: `~/AI-Agent-Setup/.claude/workflows/ai-council-runtime.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/ai-council-runtime.md`
- Plan: `AI Setup/09 - AI Council Runtime Plan.md`

Short version: before any architecture decision, irreversible action, cross-repo refactor, or new global install, Claude runs `council.py` (or the manual fallback) and pastes the decision record into the relevant Obsidian note before executing.

---

## Related

- `~/AI-Agent-Setup/.claude/CLAUDE.md` — global Claude rules.
- `AI Setup/03 - Agent Roles.md` — role definitions.
- `AI Setup/05 - AI Council Workflow.md` — in-thread council loop.
- `AI Setup/09 - AI Council Runtime Plan.md` — this phase's plan.
- `AI Setup/04 - Installation Log.md` — install history.
