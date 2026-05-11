---
name: webclaw
description: Invoke the Webclaw v0 read-only web evidence layer (Phase 5d / Layer A). Use during /shared-council-room Step 1b to convert URLs into structured cited artifacts before drafting shared_context.md. Always falls through to manual paste-back when Webclaw refuses, fails, or returns thin content. Never targets AI-chat surfaces, Helix repos, or secret-bearing URLs. GET only.
---

# Skill: webclaw (v0 — installed)

Webclaw v0 is **installed and working** at `~/AI-Agent-Setup/tools/webclaw/`. This skill is the operational contract Claude Code uses to invoke it. For planning detail (full artifact schema, council provenance, risks), read [[14 - Webclaw Plan]].

---

## Quick check before invoking

```bash
test -x ~/AI-Agent-Setup/tools/webclaw/.venv/bin/python \
  && test -f ~/AI-Agent-Setup/tools/webclaw/webclaw/cli.py \
  && echo "webclaw v0 available"
```

If absent → fall back to the manual paste path used by `/shared-council-room` Step 1 before Webclaw existed.

---

## CLI commands

```bash
# Fetch one URL → artifact JSON on stdout, copy saved to tools/webclaw/runs/<ISO>--<slug>.json
~/AI-Agent-Setup/tools/webclaw/.venv/bin/python -m webclaw.cli read <URL> [--run-id <id>]

# Search a query (v0 = manual-only; emits manual_required artifact)
~/AI-Agent-Setup/tools/webclaw/.venv/bin/python -m webclaw.cli search "<query>" [--run-id <id>]

# Fetch URL + return sections most strongly matching --focus (deterministic, no LLM)
~/AI-Agent-Setup/tools/webclaw/.venv/bin/python -m webclaw.cli summarize <URL> --focus "<topic>" [--run-id <id>]

# Print version
~/AI-Agent-Setup/tools/webclaw/.venv/bin/python -m webclaw.cli version
```

Exit codes: `0` if `failure_mode.flag == ok`, `2` otherwise.

`--run-id` stamps the artifact's `provenance.run_id`. Use the council run id when invoking inside a `/shared-council-room` run; leave default (`ad-hoc`) for one-off calls.

---

## Pre-flight (automatic — happens inside Webclaw before any fetch)

Webclaw refuses these URLs before any network call. No moderator action needed:

- **Helix tokens:** any URL whose host or path contains `helix`, `[sol]`, `[f2p]`, `[meta]` → `failure_mode.flag = refused_robots`.
- **Council surfaces:** `chat.openai.com`, `chatgpt.com`, `gemini.google.com`, `grok.com`, `x.com`, `claude.ai` → `refused_robots`.
- **Secret-shaped URLs:** `sk-...`, `xai-...`, `AIza...`, AWS access patterns inside the URL → `refused_robots`.
- **Non-http(s) schemes:** any non-http/https URL → `network`.

If pre-flight refuses, do **not** retry with a different tool. The refusal is the answer.

---

## Artifact contract (what Claude reads after every call)

Every Webclaw invocation produces a single JSON artifact matching this schema (full detail in [[14 - Webclaw Plan]] § Artifact contract):

```yaml
artifact_id: <uuid>
operation: read | search | summarize
input: { url, query, focus }
retrieval:
  method: httpx | playwright | manual | null
  fallback_chain: [...]
  attempted_at: <ISO>
  duration_ms: <int>
page_status:
  http_status: <int> | null
  final_url: <url>
  content_type: <string>
  is_authenticated_route: bool          # MUST be false for council briefs
extracted:
  text_markdown: <string>               # readability + markdownify output
  word_count: <int>
  sections: [{ heading, body }, ...]
  links_found: [...]                    # recorded, NEVER followed
citations:
  - source_url: <url>
    fetched_at: <ISO>
    publisher: <host or byline>
    title: <readability-extracted title>
    excerpt: <verbatim ≤200 words>
confidence: { level: high | medium | low, reasons: [...] }
failure_mode: { flag: <FailureFlag>, detail: <string|null> }
trace:
  schema_version: 1
  artifact_id: <uuid>
  started_at: <ISO>
  ended_at: <ISO>
  attempts: [{ method, started_at, status, http_status, bytes, error }, ...]
  notes: [...]
provenance: { webclaw_version, run_id }
```

**Fields the moderator always checks before using the artifact:**

- `failure_mode.flag` — must be `ok` to quote into a council brief. Other values → fall back to manual.
- `page_status.is_authenticated_route` — must be `false`. `true` means the page came from a logged-in route; refuse to use it (leak risk).
- `confidence.level` — `low` artifacts can still be quoted but the council brief must flag the confidence explicitly.
- `citations[0]` — must be present with `excerpt`, `publisher`, `title`, `fetched_at`.

---

## Failure modes (9 enumerated; always exactly one set)

| Flag | Meaning | Moderator action |
| --- | --- | --- |
| `ok` | Evidence extracted + citation produced. | Use the artifact. Quote into `shared_context.md`. |
| `rate_limited` | Site returned 429 / "too many requests". | Halt. Do not retry within the council run. |
| `captcha` | Anti-bot challenge detected. | Halt. Manual-only re-attempt. |
| `auth_required` | Page requires login (status 401/403 or redirect to `/login` etc.). | Halt. Webclaw does not log in. |
| `unparseable` | Page loaded but extraction returned <50 words. | Surface as low confidence; consider whether the URL is even useful. |
| `timeout` | Page exceeded configured timeout (default 20 s). | Halt. Surface duration. Manual fallback. |
| `refused_robots` | `robots.txt` disallowed OR pre-flight refused (Helix / AI-chat / secret URL). | Halt. Do **not** attempt another tool. |
| `network` | DNS / connection failure / non-http scheme / etc. | Halt. Surface the error. |
| `manual_required` | All automated paths failed; manual paste-back needed. | Print manual paste-block; wait for user. |

**No silent retries.** Each `failure_mode.flag` is recorded in `trace.attempts`; the operation halts. Retry is always a deliberate next call.

---

## Safe-use rules (binding)

1. **GET only.** Webclaw uses HTTP GET. POST / PUT / DELETE / PATCH are Autobrowse's territory (not yet built).
2. **No login automation.** Pages requiring auth halt with `auth_required`.
3. **No following links.** `links_found` is recorded but never followed.
4. **No caching.** v0 fetches every time. A bad cache silently poisons evidence; rebuild caching only after the v0 exit test passes.
5. **No AI-chat surfaces.** Pre-flight refuses council URLs.
6. **No Helix.** Pre-flight refuses Helix-token URLs.
7. **No secrets.** Pre-flight refuses URLs containing secret-shaped substrings. Never echo a secret back into a Webclaw call.
8. **Manual fallback is first-class.** If Webclaw refuses or fails, the moderator falls back to the existing paste-back path. Webclaw failure is not a council failure.
9. **Artifacts → shared_context only.** Agents do not see raw artifacts; they see the moderator's cited excerpt block in `shared_context.md`.

---

## How to wire Webclaw into `/shared-council-room` Step 1b

```bash
# Per URL in the brief:
WEBCLAW=~/AI-Agent-Setup/tools/webclaw/.venv/bin/python
RUN_DIR=~/AI-Agent-Setup/tools/ai-council/runs/<council-run-id>
mkdir -p "$RUN_DIR/evidence"

"$WEBCLAW" -m webclaw.cli read "$URL" --run-id "$COUNCIL_RUN_ID" > /tmp/webclaw-stdout.json 2>/tmp/webclaw-stderr.txt

# The CLI's stderr line "# artifact saved → <path>" tells you where the canonical artifact lives.
# Copy it into the council run folder so the council artifact is self-contained:
ARTIFACT_SRC=$(grep -o "/.*\.json" /tmp/webclaw-stderr.txt)
SLUG=$(basename "$ARTIFACT_SRC" | sed 's/^[0-9TZ-]*--//; s/\.json$//')
cp "$ARTIFACT_SRC" "$RUN_DIR/evidence/$SLUG.json"

# Then read the artifact's failure_mode.flag and decide:
#   ok → quote citation block into shared_context.md § Memory hit
#   other → log flag; fall back to manual paste path
```

The citation block to append to `shared_context.md` § Memory hit on `ok`:

```markdown
- **<title>** — `<source_url>` (publisher: `<publisher>`, fetched_at: `<ISO>`).
  Confidence: `<level>` (`<one-line reason>`). Failure mode: `ok`.
  Artifact: `evidence/<slug>.json`.

  > <verbatim excerpt ≤200 words, from citations[0].excerpt>
```

On non-`ok`:

```markdown
- **<title-or-url>** — `<source_url>` — Webclaw flag: `<failure_flag>` (`<detail>`).
  Fallback: manual paste needed. Artifact: `evidence/<slug>.json`.
```

---

## Exit-test checklist (binding gate per Plan 14)

Webclaw v0 ships only when **all** of these hold inside a real `/shared-council-room` Step 1b:

- [ ] Two or more URLs in the brief are fed through `webclaw read`.
- [ ] At least one artifact has `failure_mode.flag == ok`.
- [ ] At least one cited excerpt (verbatim ≤200 words) is quoted into `shared_context.md` § Memory hit.
- [ ] Every URL processed has a saved artifact in `<run-folder>/evidence/`.
- [ ] Every failure_mode flag is honestly recorded (no silent drops).
- [ ] No URL bypassed pre-flight (no Helix, no AI-chat, no secret-bearing URL fed in).
- [ ] At least one fallback path was exercised — manual or honest `unparseable`/`low confidence` — so the moderator has confirmed the failure-handling path works end-to-end.

A small dry-run exit-test prep (no full council) is documented in [[04 - Installation Log]] § Phase 5d.2 and the test run folder `~/AI-Agent-Setup/tools/ai-council/runs/<ISO>--webclaw-exit-test-prep/`.

---

## When to invoke Webclaw

- Inside `/shared-council-room` **Step 1b** to gather cited evidence for any URLs in the brief.
- Ad-hoc, for one-off read tasks Claude is given outside a council run (set `--run-id ad-hoc`, the default).

## When NOT to invoke

- For URLs targeting AI-chat surfaces — pre-flight refuses these; do not work around it.
- For Helix-related URLs — pre-flight refuses; do not work around it.
- For any URL the user has flagged as private or auth-walled — Webclaw does not log in.
- When a user simply wants you to read a local file — that's Claude's own file tools, not Webclaw.
- For action workflows (form fills, clicks, account changes) — that's Autobrowse, not Webclaw.

---

## Status

- **Installed:** 2026-05-11 (Phase 5d.1 in [[04 - Installation Log]]).
- **Approved:** AI Council run `20260511-012842--next-layer-decision`, Codex gate `approved` with six binding conditions.
- **Exit test:** **pending** — the next `/shared-council-room` run's Step 1b must use Webclaw end-to-end with ≥2 cited artifacts. A dry-run prep (example.com + modelcontextprotocol.io) is logged in [[04 - Installation Log]] § Phase 5d.2.
- **Version:** `0.0.0`.

---

## Related

- Plan: [[14 - Webclaw Plan]] — full artifact contract, trace schema, failure modes, checkpoint rule.
- Plan: [[12 - Shared Council Room Protocol]] — Step 1b consumes Webclaw artifacts.
- Plan: [[11 - Future Automation Layers]] — Layer A.
- Plan: [[13 - Model Connector Registry]] — Webclaw is a tool Claude Code uses, not a council member.
- Workflow: `~/AI-Agent-Setup/.claude/workflows/shared-council-room.md` § Step 1b.
- Skill: `~/AI-Agent-Setup/.claude/skills/shared-council-routing.md` § Webclaw — read-only evidence layer.
- Sandbox: `~/AI-Agent-Setup/tools/webclaw/` (CLI lives under `webclaw/cli.py`, venv at `.venv/`).
- Log: [[04 - Installation Log]] — Phase 5d.1 (install) + Phase 5d.2 (exit-test prep).
