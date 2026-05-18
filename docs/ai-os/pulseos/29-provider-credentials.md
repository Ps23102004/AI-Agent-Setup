# PulseOS — Provider Credentials

How to give PulseOS the API keys for the AI Council's Tier-3 web providers
(ChatGPT/OpenAI, Gemini, Grok) **without ever committing a secret**.

- **Date:** 2026-05-18
- **Scope:** env-var-driven provider status only. PulseOS does **not** make live
  model API calls yet — that is a separate, Codex-reviewed, Parth-gated phase.

## The three env vars

| Env var | Provider | Council rail |
|---------|----------|--------------|
| `OPENAI_API_KEY` | OpenAI / ChatGPT | `chatgpt` (Tier 3) |
| `GEMINI_API_KEY` | Google Gemini | `gemini` (Tier 3) |
| `XAI_API_KEY` | xAI / Grok | `grok` (Tier 3) |

## Status — 2026-05-18

All three keys are **set** in `tools/dashboard/pulseos/.env.local` (git-ignored,
never committed). The three web rails are therefore `env-configured` in
`COUNCIL_RAIL_INFO`, and their dashboard cards show **Configured**. This was
verified by **presence only** — the key *values* were never read or printed.
The full provider registration: `30-provider-rails.md`.

## The rule

**Secrets never enter the repo.** No key value goes in a commit, a note, a
filename, a config file, or chat. Keys live only in your environment, read at
runtime. This is the binding rule in the repo `CLAUDE.md`.

- `.env.example` — committed. A template with the var **names** and no values.
- `.env.local` — **never committed**. Git-ignored (`.gitignore`: `.env*.local`).
  This is where the real values go if you use the project-local option.

## Setting the values — pick one

### Option A — shell profile (global, all projects)

Add to `~/.zshrc` (or a git-ignored `~/.secrets` file that `~/.zshrc` sources):

```bash
export OPENAI_API_KEY="…"
export GEMINI_API_KEY="…"
export XAI_API_KEY="…"
```

Then `source ~/.zshrc`. Start the dashboard from a shell that has these set.

### Option B — project-local `.env.local`

From `tools/dashboard/pulseos/`:

```bash
cp .env.example .env.local      # then edit .env.local and fill in real values
```

Next.js auto-loads `.env.local` for `npm run dev` / `npm run build`. `.env.local`
is git-ignored — confirm `git status` never lists it before you commit.

## How PulseOS uses them

The `/api/status` route checks, **server-side**, whether each web provider's
`apiKeyEnv` var is set:

- It reads only the **presence** of the var (`length > 0`). The value is never
  read into the payload, logged, or sent to the browser.
- A web provider shows **"Configured"** on the dashboard iff its env var is set,
  and **"not set"** otherwise — with a hint pointing here.
- `pulseos.config.json` marks `openai`, `gemini`, and `grok` with
  `"status": "env-check"`.

That is the whole integration. **No request is made to any provider.** The
dashboard reflects *configuration*, not connectivity.

## Rotation

If a key is ever exposed — pasted into a chat, a log, a screen-share — **rotate
it** at the provider console (OpenAI / Google AI Studio / xAI). Rotation is
free and instant; treat any exposed key as burned.

## STOP LINE

Setting these env vars marks providers *configured*. It does **not** authorize
live calls. Before PulseOS (or the AI Council runtime) makes a real
ChatGPT/Gemini/Grok API request, a **fresh Codex review + explicit Parth
approval** is required — see `codex-review-ai-council-runtime.md` §7 ("any model
API call"). Until then: configured, not connected.
