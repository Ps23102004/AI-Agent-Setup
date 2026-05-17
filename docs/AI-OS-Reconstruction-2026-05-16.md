# AI Operating System — State Reconstruction & Rebuild

**Date:** 2026-05-16 · **Operator:** Claude Code · **Reviewer:** Codex CLI 0.130.0
**Verdict:** Codex `approve` (transcript `2026-05-17T033753Z-aios-rebuild-rereview`)

This document is the durable record of a full state-reconstruction and
command-system build of the AI Operating System. It was produced from disk,
git, and docs only — no prior chat memory.

---

## 1. Reconstructed state

### Runtime — all operational
| Tool | Version | State |
| --- | --- | --- |
| Codex CLI | 0.130.0 | ✅ authenticated (OAuth) |
| Ollama | 0.23.2 | ✅ 4 models, generation + embeddings OK |
| GitNexus | 1.6.4 | ✅ CLI + MCP; no repos indexed yet |
| Claude Code | 2.1.140 | ✅ |
| MCP layer | — | ✅ gitnexus / obsidian-mind / playwright connected; Slack needs auth |

Local models: `deepseek-r1:14b`, `qwen2.5-coder:14b`, `qwen3-coder:30b`,
`nomic-embed-text`.

### Component categorisation
- **DONE:** `.claude/` (skills, subagents, workflows, CLAUDE.md), `obsidian-mind`
  (indexer + search + MCP server), `scripts/` (14 operator helpers), Obsidian
  vault (258 notes, full Phase 2→11 history).
- **HALF DONE:** `tools/autobrowse` (uncommitted v0.2 OR-set feature),
  `tools/ai-council` + `tools/council-dispatcher` (docs only, by design — no
  code until install approval).
- **DEGRADED:** OpenClaw gateway (up on :18789; `imessage` provider crash-loops
  pending macOS Full Disk Access; global CLI 3 versions behind config).
- **UNTESTED:** `tools/webclaw` (working package, empty `tests/`).
- **OPTIONAL / dormant:** RuFlo (built, not on PATH), Octogent (`dist/` built,
  not running), vendored clones (`mcp-servers`, `spec-kit`, orchestration/*).
- **DEPRECATED:** `.claude/subagents/codex-reviewer.md` (staged for deletion).
- **NOT BUILT:** Pulse dashboard (future-stack).

## 2. ChatGPT migration verdict — VERIFIED COMPLETE

The full ChatGPT export (146 MB, 191 conversations, ~746K words) was genuinely
migrated into curated knowledge — corroborated by three independent records.

- **Imported & curated:** 6 distilled vault notes + 9 SOPs (from the 63-chat
  Helix cluster), all with `source:` frontmatter.
- **Remains raw (intentional):** all 191 transcripts — kept out of the vault
  graph; archived in 3 places.
- **Excluded (intentional):** low-value lookups, personal chatter,
  time-sensitive content, sub-60-word chats.
- **Should still ingest:** the 32 University conversations (only CSCI 424 was
  curated); a per-conversation pass of the 15 AI/Agent chats.
- **⚠ Security follow-up:** `SECURITY_REVIEW.md` flags 3 HIGH-severity live
  credentials in an older April export with no confirmed revocation; the May
  191-conversation export was never secret-scanned.

## 3. AI stack status

Operational: Codex, Ollama + all models, GitNexus, Claude Code, MCP layer,
obsidian-mind search, OpenClaw gateway HTTP.

Failures / faults found:
1. OpenClaw `imessage` provider crash-loop — needs macOS Full Disk Access.
2. OpenClaw global CLI version drift (`2026.2.3-1` vs config `2026.5.12-beta.1`).
3. obsidian-mind — 25 reproducible embed failures on `jank-lang__jank__673`
   Codex transcripts (oversized/malformed chunks → Ollama 500).
4. Stale docs: autobrowse README, obsidian-mind README, vault
   `Known Limitations` note.

## 4. Fixes applied (Phase 3)

- **Git hygiene** — added a vendored-clones ignore block to `.gitignore`; the 5
  third-party clones (each with a nested `.git/`) are now untracked. Created
  `tools/orchestration/VENDORED.md` recording their upstreams + pinned SHAs.
- **obsidian-mind README** — corrected stale "code not yet written / MCP not
  built" status; the server is built, registered, and connected.
- **obsidian-mind re-embed** — re-ran the Project Helix folder; the 25 failures
  proved reproducible (not transient) → logged as a known issue, not a hotfix.

Deferred (need user action):
- OpenClaw global CLI upgrade — `openclaw update` is install-gated; run manually.
- OpenClaw `imessage` — grant Full Disk Access in System Settings.
- `Known Limitations` vault note — reconcile with Phase 12 reality.

## 5–7. Command system, wrappers, master prompts

Three-layer reusable command system (Codex-approved):

- **`bin/` — 9 shell wrappers** (`ai-status`, `ai-test`, `ai-models`,
  `ai-helix`, `ai-council`, `ai-project`, `ai-ingest`, `openclaw-local`,
  `gitnexus-start`) + `_lib.sh`, `aliases.sh`. Plain shell, bash 3.2, work in
  any terminal.
- **`.claude/commands/` — 12 slash commands** (`/helix`, `/project`,
  `/ai-council`, `/workflow`, `/ingest`, `/models`, `/test-ai-os`, `/status`,
  `/openclaw`, `/local-llm`, `/research`, `/code`). Claude-side orchestration.
- **`prompts/` — 7 master prompts** (helix, ai-council, project-onboarding,
  repo-analysis, knowledge-ingest, coding-workflow, debug-workflow).
  Model-agnostic — usable by Claude, Codex, and local LLMs.

Install the shell layer: `echo 'source ~/AI-Agent-Setup/bin/aliases.sh' >> ~/.zshrc`

## 8. Validation checklist

The living validation suite is `bin/ai-test` (exit 1 on any FAIL). Last full
run: **25 PASS, 0 WARN, 0 FAIL**. It checks: core CLIs · Codex auth · all 4
Ollama models · embeddings · live generation · OpenClaw gateway · launchd ·
Obsidian vault · obsidian-mind venv/index/MCP · 3 MCP servers · the 9 wrappers ·
command + prompt counts.

## 9. Readiness score — 84 / 100

| Area | Score |
| --- | --- |
| Core runtime (CLIs, models, MCP) | 29 / 30 |
| Memory layer (vault, semantic index) | 13 / 15 |
| Orchestration (OpenClaw, RuFlo, Octogent) | 10 / 15 |
| ChatGPT migration | 9 / 10 |
| Command / wrapper / prompt system | 19 / 20 |
| Git hygiene & docs | 4 / 10 |

Deductions: OpenClaw `imessage` crash-loop + version drift; 25 embed failures;
RuFlo/Octogent dormant; Pulse unbuilt; uncommitted autobrowse v0.2 + stale
autobrowse/vault docs.

## Punch list (next actions)

1. Grant macOS Full Disk Access to OpenClaw → stops the `imessage` crash-loop.
2. Run `openclaw update` to align the global CLI to `2026.5.12`.
3. Investigate the 25 obsidian-mind embed failures (chunk-size cap in `embed.py`).
4. Commit the command system (see commit plan); finish or shelve autobrowse v0.2.
5. Reconcile the vault `Known Limitations` note with Phase 12 reality.
6. Secret-scan the May ChatGPT export; confirm the April credential revocations.

_Codex review transcripts: `~/AI-Brain/codex-gate-transcripts/2026-05-17T0334*`._
