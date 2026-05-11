---
name: council-auto-dispatch
trigger: /council-auto-dispatch
description: Mode B assisted dispatch wrapper for the /shared-council-room workflow (Phase 6a.2). Drives ChatGPT/Gemini/Grok browser sessions via Playwright MCP while requiring human approval at five binding checkpoints. Codex CLI stays manual. No autonomous submit; manual fallback first-class. Reduces paste-cycle friction by ~70% without removing human-in-the-loop.
---

# Workflow: /council-auto-dispatch  *(Mode B — assisted)*

Sub-workflow of `/shared-council-room`. Replaces the **paste-block dispatch step** for ChatGPT, Gemini, Grok with a Playwright-driven dispatcher that **stages prompts → pauses for user approval → submits → captures replies → pauses again for save approval**.

**Codex (Tier 1) stays manual** — there's no browser surface to automate for native CLI.

**Status:** Phase 6a.2 prototype. Plan: [[16 - Council Auto-Dispatch Layer]]. Sandbox docs: `~/AI-Agent-Setup/tools/council-dispatcher/`.

---

## When to invoke

Invoke automatically when:

- Inside a `/shared-council-room` run AND the user has explicitly enabled Mode B (`mode: assisted` in the brief OR the `/council-auto-dispatch` trigger fires).
- The Playwright MCP is registered AND profile dirs exist for the routed sessions AND session-health pre-flight passes.

Invoke **after asking once** when:

- Mode B is available but the user might prefer manual paste for this run (e.g., a sensitive task where slow review is the point).

Do **not** invoke for:

- The first run after any browser update or AI-product UI change (selectors may have drifted — verify manually first).
- Any task whose brief contains Helix tokens (refuses at the packet boundary).
- Any session that has not been warmed up (logged in + one warm-up message) in the last 7 days.
- A council run where Mode B prerequisites aren't met (Playwright MCP not registered, profile dir missing, session unauthenticated).

---

## Hierarchy (binding, unchanged from [[12 - Shared Council Room Protocol]])

Mode B does **not** change the council hierarchy:

- Tier 1 (Codex): final reviewer — **stays manual**.
- Tier 2 (ChatGPT): workflow + prompt + research manager — Mode B drives the browser.
- Tier 3 (Gemini): researcher — Mode B drives the browser, Deep Research toggle handled.
- Tier 3 (Grok): critic — Mode B drives the browser.
- Tier 4 (Claude Code): operator + moderator — runs Mode B; respects checkpoints.

The hierarchy determines **what each agent does**; Mode B determines **how their packet gets to them**.

---

## The five binding checkpoints

```
Checkpoint A  — before any browser is touched
Checkpoint B  — after prompts are staged, BEFORE click-send  ★ submit gate
Checkpoint C  — after replies captured, BEFORE save
Checkpoint D  — after all browser sessions, before Codex paste-block
Checkpoint E  — after Codex reply, before next turn
```

Each checkpoint waits for one of the user keywords (`go`, `manual`, `skip <agent>`, `edit <agent>`, `submit <agent>`, `abort`). Without a keyword, the dispatcher does nothing.

The checkpoints are not negotiable in v0. Removing any of them requires a fresh `/shared-council-room` council to authorize it.

---

## Mandatory rule sequence (per turn)

This workflow is **invoked** by `/shared-council-room` at its Turn-1 and Turn-2 dispatch steps. It replaces the paste-block contract for the browser-driven sessions; everything else (memory query, brief, classify, pre-flight, synthesis) is unchanged.

### 1. Read context from the parent run

- Run id: from the parent `/shared-council-room` invocation.
- Run folder: `~/AI-Agent-Setup/tools/ai-council/runs/<run-id>/`.
- Roster: per the parent brief — which agents are routed Mode B, which are manual.
- Turn number: 1 or 2.
- Per-agent packets: already built by the parent workflow.

### 2. Pre-flight sweep

For each Mode-B-routed session:

- Helix token check on the packet → halt if any hit.
- Secret pattern check (`sk-`, `xai-`, `AIza`, AWS access patterns) → halt if any hit.
- Path scan on packet content → only allow paths under `~/AI-Agent-Setup/` and `~/AI-Brain/Obsidian-Vault/`.
- Confirm Playwright MCP is callable (`mcp__playwright__browser_snapshot` is in the available tool list).
- Confirm profile dirs exist for each routed session under `~/AI-Agent-Setup/tools/browser-orchestration/profiles/`.

Any failure → halt the session, fall back to manual for that session, continue with others.

### 3. Checkpoint A — pre-flight ack

Print to user:

```
Mode B dispatch for Turn <N>:
  - Mode B sessions: <list>
  - Manual sessions: <list> (Codex always manual)
  - Run folder: <path>
  - Packet sizes: <agent>=<bytes> ...

Type:
  `go`       to proceed to session health check
  `manual`   to fall back to all-manual for this turn
  `abort`    to halt the run
```

Wait for user keyword.

### 4. Session-health check (per Mode-B session)

For each session:

- `browser_tabs` list → discover any existing tabs.
- `browser_navigate <session home URL>`.
- `browser_snapshot`.
- String-match snapshot against the authenticated/unauthenticated signals from `~/AI-Agent-Setup/tools/council-dispatcher/browser-state.md` § Session-health pre-flight.

Results:
- `authenticated` → ready for dispatch.
- `unauthenticated` → fall back to manual for this session; print re-authentication instructions.
- `unknown` → halt this session; save snapshot path; surface to user.

### 5. Stage prompts (per authenticated session, BEFORE click-send)

For each session:

- Open a new chat (`browser_click` the `New chat` affordance — see `~/AI-Agent-Setup/tools/council-dispatcher/selectors.md`).
- Confirm via snapshot that the chat is empty.
- Compute `packet_size_bytes = len(packet.encode("utf-8"))`.
- **Route by size** (per [[16 - Council Auto-Dispatch Layer]] § Mode B v1 packet-size-aware dispatch):
  - `packet_size_bytes <= 8192` → `dispatch_mode = browser_type`. Use `browser_type element=<input> text=<packet>` (no `submit=true`).
  - `packet_size_bytes > 8192` → `dispatch_mode = clipboard_paste`. Write packet to `<run-folder>/raw/turn<N>-<agent>.staged.txt`; run `pbcopy < <that path>`; `browser_click <input>` to focus; `browser_press_key "Meta+v"` (macOS) OR `browser_evaluate` with `document.execCommand('insertText', …, await navigator.clipboard.readText())`.
- For Gemini with Deep Research flag in the packet: `browser_click` the Deep Research toggle before typing; confirm via snapshot that the toggle is on.
- Confirm staging via snapshot — first 60 chars of input text must match first 60 chars of packet.
- If `browser_type` route appears truncated (input length < expected by >5 chars), flag as `packet_oversize`, clear input, re-stage via `clipboard_paste`, record `fallback_used = "browser_type→clipboard"`.
- If `clipboard_paste` route fails (pbcopy unavailable, focus lost, or post-paste verification fails), escalate to `manual` for that session with `fallback_used = "clipboard→manual"`.

If staging fails for any session → retry once → if still failed → fall back to manual for that session.

**Do NOT click Send yet.**

### 6. Checkpoint B — submit gate (BINDING)

Print to user:

```
Prompts staged in <N> sessions:
  1. ChatGPT — "<first 60 chars of packet>..."
  2. Gemini  — "<first 60 chars>..."   [Deep Research: <on | off>]
  3. Grok    — "<first 60 chars>..."

Type:
  `go`             to submit ALL staged prompts
  `submit <agent>` to submit just one
  `edit <agent>`   to re-stage one (will re-snapshot the input)
  `manual <agent>` to fall back to manual for one
  `abort`          to halt the run
```

Wait for user keyword. **Nothing is sent without explicit user action.**

### 7. Submit + capture (per agent in submit list)

For each agent the user authorized:

- `browser_click` the send button (see `selectors.md`).
- `browser_wait_for { textGone: "Stop generating" }` OR poll snapshot every 2s until stable for 5s OR 120s hard timeout.
- `browser_snapshot` → capture the assistant message block.
- Normalize: strip nav chrome, preserve markdown.
- Save **raw** snapshot to `<run-folder>/raw/turn<N>-<agent>.txt` (audit trail).
- Apply `failure-modes.md` flag table to detect `captcha`, `rate_limited`, `unparseable`, `timeout`, `staging_failed`, `policy_violation`, etc.

### 8. Checkpoint C — save gate

Print to user:

```
Captured <N> replies from Turn <N>:
  1. ChatGPT — <word_count> words; flag=<ok|…>; first 80 chars: "<…>"
  2. Gemini  — <word_count> words; flag=<…>; first 80 chars: "<…>"
  3. Grok    — <word_count> words; flag=<…>; first 80 chars: "<…>"

Failures (if any):
  - <agent>: <flag> — <one-line detail>

Type:
  `go`            to save all to turn<N>/<agent>.md
  `edit <agent>`  to paste a replacement for one agent
  `skip <agent>`  to drop one agent's reply
  `abort`         to halt the run
```

Wait for user keyword. Raw captures already on disk; checkpoint C controls the **normalized** save.

### 9. Save normalized replies + trace artifact

For each accepted reply:

- Write normalized markdown to `<run-folder>/turn<N>/<agent>.md`.
- Append a Mode-B-events entry to `<run-folder>/shared_context.md` § Mode B events:
  - `session`, `turn`, `flag`, `detail`, `snapshot_path`, `recovery_taken`.
- **Write the trace artifact** to `<run-folder>/traces/turn<N>-<agent>-trace.json` matching the v1 schema (see `mode-b-flow.md` § Trace artifact schema). Fields:
  - `target`, `checkpoint_state`, `approval_state`, `dispatch_mode`, `packet_size_bytes`, `packet_size_threshold_bytes`, `capture_status`, `fallback_used`, `failure_mode`, `timestamps {staged, submitted, captured}`, `artifacts {reply_md, raw_snapshot}`, `notes`.
- The trace MUST be written **even on failure paths** (e.g., `captcha`, `auth_required`, `packet_oversize` with `fallback_used = "clipboard→manual"`). Failure traces are the most valuable observability signal.

### 10. Codex paste-block + checkpoint D

Mode B does **not** dispatch Codex. Print the Codex packet as a regular paste-block (per the parent `/shared-council-room` workflow). Wait for user paste-back. Save Codex reply to `<run-folder>/turn<N>/codex.md`.

### 11. Checkpoint E — turn advance

Print:

```
Turn <N> complete. Replies saved to:
  <list of files>

Type:
  `go`     to advance to Turn <N+1> or to synthesis (compact mode)
  `abort`  to halt the run; state saved to <run-folder>/state.json
```

Wait for user keyword.

---

## Stop conditions (halt-the-run, not just one session)

Any of these halts the entire run:

- User types `abort` at any checkpoint.
- CAPTCHA detected on any session (see `failure-modes.md` § CAPTCHA policy).
- Helix token detected in any packet or reply.
- Secret pattern detected in any captured reply.
- Browser forced-update dialog blocks any session.
- ≥2 sessions hit rate-limit in the same turn.
- Any reply contains a destructive UI suggestion (delete chat, change settings, DM another user).
- Power state change (sleep / lid close) → halt at next checkpoint, save state.

Halt-the-run saves state to `<run-folder>/state.json` so the user can resume manually from the last clean checkpoint.

---

## Output contract (per Mode B turn)

```yaml
turn: 1 | 2
mode_b_sessions:
  ChatGPT: { staged: yes|no, submitted: yes|no, flag: <FailureFlag>, file: <path or null> }
  Gemini:  { ... }
  Grok:    { ... }
manual_sessions:
  Codex:   { paste_block_printed: yes, reply_saved: yes, file: <path> }
  <agent>: { fell_back_from: mode-b, reason: <flag>, ... }
checkpoint_history:
  A: { user_keyword: go|manual|abort, at_timestamp: ISO }
  B: { user_keyword: go|submit X|edit X|abort, at_timestamp: ISO }
  C: { user_keyword: go|edit X|skip X|abort, at_timestamp: ISO }
  D: { paste_block_dispatched: yes }
  E: { user_keyword: go|abort, at_timestamp: ISO }
events: list[{ session, turn, flag, detail, snapshot_path, recovery_taken }]
trace_files:
  ChatGPT: <run-folder>/traces/turn<N>-chatgpt-trace.json | null
  Gemini:  <run-folder>/traces/turn<N>-gemini-trace.json  | null
  Grok:    <run-folder>/traces/turn<N>-grok-trace.json    | null
```

This output is appended to `<run-folder>/shared_context.md` § Mode B events and consumed by the parent workflow's synthesis. Trace artifacts live alongside in `<run-folder>/traces/`.

---

## What this workflow does NOT do

- Does not dispatch Codex.
- Does not click `Send` autonomously — checkpoint B is binding.
- Does not log in to any session.
- Does not solve CAPTCHAs.
- Does not modify session settings.
- Does not run in headless mode.
- Does not retry CAPTCHA / rate-limit failures within the same turn.
- Does not replace the `/shared-council-room` workflow — it's a sub-workflow invoked from one.

---

## Related

- Plan: [[16 - Council Auto-Dispatch Layer]] — full Phase 6a.2 plan.
- Plan: [[17 - Obsidian Vault Git Plan]] — rollback substrate this workflow depends on.
- Plan: [[12 - Shared Council Room Protocol]] — the parent workflow this one extends.
- Plan: [[10 - Browser Session Orchestration Plan]] § Stage 5b — semi-auto transport.
- Plan: [[14 - Webclaw Plan]] § Failure modes — same failure-flag enum.
- Skill: `~/AI-Agent-Setup/.claude/skills/council-auto-dispatch.md` — invocation mechanics.
- Skill: `~/AI-Agent-Setup/.claude/skills/browser-session-routing.md` — underlying transport.
- Sandbox: `~/AI-Agent-Setup/tools/council-dispatcher/` — README, `mode-b-flow.md`, `browser-state.md`, `selectors.md`, `failure-modes.md`.
