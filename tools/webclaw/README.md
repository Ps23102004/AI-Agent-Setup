# Webclaw — read-only web evidence layer

Project-local sandbox for **Webclaw v0**. Phase 5d / Layer A in [[11 - Future Automation Layers]]. Approved by the AI Council on 2026-05-11 (run `20260511-012842--next-layer-decision`).

**Status:** sandbox scaffold only. No code, no installs, no APIs, no keys. Implementation begins on Parth's explicit "go" for v0.

**Full plan:** see `AI Setup/14 - Webclaw Plan.md` in the Obsidian vault. This README is the operational surface; the vault note is the planning surface.

---

## v0 scope (binding — set by Codex's gate)

These six conditions are not negotiable inside v0. Any change requires a new `/shared-council-room` run.

1. **Read-only.** No form submission, no clicking stateful controls, no account actions, no write-capable browser automation. Webclaw fetches and parses; it never acts.
2. **No APIs, no OpenRouter, no paid keys, no per-token billing, no global installs** without explicit approval. Project-local `.venv/` only. The only external dependencies are local Python packages (`httpx`, `readability-lxml`, `markdownify`, `pydantic`, `typer`, `rich`).
3. **Manual fallback is first-class**, not an afterthought. When automated retrieval fails, Webclaw prints a paste-block and the user pastes the content back. This is the *third* mode of every operation, not a degraded edge case.
4. **Helix repos are out of scope.** Pre-flight rejects any URL or path containing `helix`, `[sol]`, `[f2p]`, `[meta]`.
5. **Artifact contract is binding.** Every operation returns a structured artifact with citations, retrieval method, page status, extracted evidence, confidence level, failure mode, and a lightweight trace schema. See the vault plan § Artifact contract for the full shape.
6. **Checkpoint gate after Webclaw v0 trials** before Autobrowse / RuFlo / Octogent / Pulse work begins. The exit test is "the next council run's brief is built by Webclaw, not by hand, with ≥2 cited artifacts."

---

## What's in this directory (today)

```
~/AI-Agent-Setup/tools/webclaw/
├── README.md         ← this file
├── .env.example      ← placeholder (no keys, ever)
└── .gitignore        ← ignores .venv/, runs/, __pycache__/, *.pyc, .env
```

After implementation (not yet present):

```
├── .venv/                   ← project-local Python venv (gitignored)
├── webclaw/                 ← Python package
│   ├── __init__.py
│   ├── artifact.py
│   ├── http_fetch.py
│   ├── playwright_fetch.py
│   ├── extract.py
│   ├── search.py
│   ├── summarize.py
│   └── cli.py
├── tests/
└── runs/                    ← per-invocation JSON artifacts (gitignored)
```

---

## Three retrieval modes (auto-select with explicit fallback)

```
1. httpx           — static pages. Default. Lowest blast radius.
2. playwright      — JS-rendered pages. Only if Playwright MCP is registered AND a non-AI-chat profile dir exists.
3. manual          — paste-back fallback. Always available. First-class, not last-resort.
```

The fallback is **explicit and recorded** in every artifact's `trace.attempts`. No silent fallback. The artifact always tells you which mode produced the evidence.

**Never headless against logged-in AI chats.** Webclaw does not target `chat.openai.com`, `gemini.google.com`, `grok.com`, `x.com/i/grok`, or `claude.ai` — those are council surfaces, not research targets.

---

## CLI surface (planned, after implementation)

```bash
webclaw read <URL>                            # → artifact JSON
webclaw read --urls urls.txt                  # → array of artifacts
webclaw search "<query>"                      # → array of search-result artifacts
webclaw summarize <URL> --focus "<topic>"     # → brief artifact with cited paragraphs
```

Every command emits exactly one artifact (or one array) to stdout in JSON, and appends a copy to `runs/<ISO-timestamp>--<slug>.json` (gitignored).

---

## Pre-flight rules (binding, run on every invocation after implementation)

1. **URL safety:** reject any URL whose host or path contains `helix`, `[sol]`, `[f2p]`, `[meta]`.
2. **AI-chat refusal:** reject URLs targeting council surfaces (the five listed above).
3. **robots.txt respect:** fetch and honor `robots.txt`. Per-URL overrides are user-explicit only, never automated.
4. **Secret regex:** scan the URL for `sk-`, `xai-`, `AIza`, AWS access patterns before fetching. Halt on any hit (a URL should never carry a secret; if it does, halt and surface).
5. **No mutation:** Webclaw uses HTTP GET only. POST / PUT / DELETE / PATCH are out of scope (they belong to Autobrowse, Layer B).

---

## Failure modes (enumerated; one always set on operation end)

| Flag | Meaning |
| --- | --- |
| `ok` | Evidence extracted, citation produced. |
| `rate_limited` | 429 / "too many requests". Halt; never retry blind. |
| `captcha` | Anti-bot challenge. Halt; manual-only re-attempt. |
| `auth_required` | Page redirected to login. Halt; Webclaw does not log in. |
| `unparseable` | Loaded but extraction returned <50 words. Surface as `confidence: low`. |
| `timeout` | Exceeded configured timeout. Halt; surface duration. |
| `refused_robots` | `robots.txt` disallowed. Halt. |
| `network` | DNS / connection failure. Halt; surface the error. |
| `manual_required` | All automated paths failed; manual paste-back needed. |

No silent retries.

---

## Proposed install (NOT run; install is a separate user-approved step)

```bash
cd ~/AI-Agent-Setup/tools/webclaw
python3 -m venv .venv
./.venv/bin/pip install --upgrade pip
./.venv/bin/pip install httpx readability-lxml markdownify pydantic typer rich
printf "%s\n" ".env" ".venv/" "runs/" "__pycache__/" "*.pyc" > .gitignore
```

Verification (also not run yet):

```bash
./.venv/bin/python -c "import httpx, readability, markdownify, pydantic, typer, rich; print('ok')"
./.venv/bin/python -m webclaw.cli read https://example.com   # → artifact JSON
```

Reversal:

```bash
rm -rf ~/AI-Agent-Setup/tools/webclaw/.venv
# or, full clean:
rm -rf ~/AI-Agent-Setup/tools/webclaw/
```

The install gate is [[04 - Installation Log]]. Implementation does not start until Parth explicitly approves.

---

## How Claude invokes Webclaw (after implementation)

- Skill: `~/AI-Agent-Setup/.claude/skills/webclaw.md` — invocation mechanics.
- Workflow integration: every `/shared-council-room` Step 1 (memory-hit → cited brief excerpt) will call `webclaw read` for each URL the memory hit surfaces, and append the resulting artifacts verbatim into `council-brief.md` § Memory hit. That is the exit test for v0.
- No Tier-3 council agent invokes Webclaw directly. Claude Code is the only caller; the artifacts are bundled into briefs for Tier 1–3 agents to consume as evidence.

---

## Boundaries (binding)

- **Does NOT** install Playwright MCP. Webclaw delegates to it only if it's already registered.
- **Does NOT** log in to anything. If a page requires auth, Webclaw halts with `auth_required`.
- **Does NOT** automate destructive UI (delete, settings, DMs). Read-only HTTP GET only.
- **Does NOT** follow links recursively. v0 fetches the requested URL only; `links_found` is recorded but never followed.
- **Does NOT** cache. v0 fetches every time; caching is a v1 question after the checkpoint.
- **Does NOT** target AI-chat surfaces. Those are council surfaces, not research targets.
- **Does NOT** carry secrets. `.env` stays a placeholder; no API keys, no tokens.
- **Does NOT** persist cookies. Webclaw's `httpx` is cookie-less by default; Playwright delegation uses an existing profile dir but never reads cookies into Webclaw's own state.

---

## Related

- Plan: `AI Setup/14 - Webclaw Plan.md` — full v0 plan, artifact contract, trace schema, failure modes.
- Plan: `AI Setup/11 - Future Automation Layers.md` — Layer A sequencing.
- Plan: `AI Setup/10 - Browser Session Orchestration Plan.md` — transport rules Webclaw inherits.
- Skill: `~/AI-Agent-Setup/.claude/skills/webclaw.md` — invocation mechanics (stub today).
- Log: `AI Setup/04 - Installation Log.md` — Phase 5c.3 (council decision) + Phase 5d (this scaffold).
- Council run: `~/AI-Agent-Setup/tools/ai-council/runs/20260511-012842--next-layer-decision/`.
