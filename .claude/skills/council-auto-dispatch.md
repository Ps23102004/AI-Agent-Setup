---
name: council-auto-dispatch
description: Invoke the Mode B assisted Council Auto-Dispatch wrapper (Phase 6a.2 prototype). Drives ChatGPT/Gemini/Grok browser sessions via Playwright MCP while pausing for user approval at the 5 binding checkpoints (A pre-flight, B submit gate, C save gate, D Codex paste-block, E turn advance). Codex stays manual. No autonomous submit. No CAPTCHA solving. No login automation. Headed Chromium only. Manual fallback per session first-class.
---

# Skill: council-auto-dispatch (Mode B)

Mechanics for the `/council-auto-dispatch` workflow. The workflow defines policy (when, why, what's logged). This skill defines the *mechanics* — which Playwright tool, which checkpoint keyword, which fallback.

For the full Phase 6a.2 plan, see [[16 - Council Auto-Dispatch Layer]] in the vault. For sandbox docs (`mode-b-flow.md`, `browser-state.md`, `selectors.md`, `failure-modes.md`), see `~/AI-Agent-Setup/tools/council-dispatcher/`.

---

## When to invoke

- Inside a `/shared-council-room` run that has explicitly opted into Mode B (`mode: assisted` in the brief).
- For Turn 1 and Turn 2 dispatch steps only. Synthesis (Stage A/B/C) stays separate.
- Only for Tier 2 + Tier 3 sessions (ChatGPT, Gemini, Grok). Codex (Tier 1) stays manual.
- Only when Playwright MCP is callable and at least one routed session is authenticated.

## When NOT to invoke

- The user has not explicitly approved Mode B for this run.
- Playwright MCP is unavailable (`mcp__playwright__*` tools not in the deferred list).
- Profile dirs missing for the routed sessions.
- First run after a major Chrome/Chromium update — selectors may have drifted; verify manually first.
- For Helix-related work.
- For any session showing a CAPTCHA, anti-bot challenge, or sign-in form.

---

## Safe browser rules (binding)

These rules carry over from [[10 - Browser Session Orchestration Plan]] and [[16 - Council Auto-Dispatch Layer]]:

1. **Headed only.** No headless mode against logged-in AI chats.
2. **One conversation per session per run.** No parallel chats; no second tab.
3. **One profile per session.** Profile dirs at `~/AI-Agent-Setup/tools/browser-orchestration/profiles/<session>/`. Never share.
4. **No destructive UI actions.** No chat deletion, no settings changes, no DMs, no logouts.
5. **GET-style chat interactions only.** Type → click `Send` → read reply. No form-action chains beyond that.
6. **Rate cap ≤30 messages/session/hour.** Inherited from [[10]] § Workflow rules.
7. **Per-session profile dir is sensitive.** Gitignored. Never copy into vault or council run folder.
8. **Headed window is part of the safety surface.** The user can see what's happening and intervene.

---

## Approval checkpoints (5; binding)

The dispatcher pauses at each and waits for a single-keyword user response:

| # | When | Default `go` keyword does | `abort` does |
| --- | --- | --- | --- |
| **A** | Before any browser session touched | Proceeds to health check | Halts the turn |
| **B** | Prompts staged in chat inputs, **before** any `Send` click | Submits all staged prompts | Halts; user finishes manually |
| **C** | Replies captured, **before** normalized save | Saves normalized replies | User can `edit <agent>` or `skip <agent>` |
| **D** | All Mode B sessions done; Codex paste-block coming | Prints Codex paste-block | Halts; user finishes turn manually |
| **E** | After Codex reply, before next turn | Advances to next turn | Halts; state saved |

**Vocabulary (single keyword per checkpoint):**

```
go              proceed
manual          fall back to manual for this whole turn
manual <agent>  fall back for one agent
skip <agent>    mark agent unavailable for this turn
edit <agent>    replace a staged prompt or captured reply via paste-back
submit <agent>  at checkpoint B, submit just one of the staged prompts
abort           halt run; save state to <run-folder>/state.json
```

The dispatcher **never** auto-times-out a checkpoint. Without a keyword, it does nothing.

---

## CAPTCHA policy (binding)

**Detect → halt → never solve.**

1. Scan every post-action snapshot for CAPTCHA strings (`Verify you are human`, `Are you a robot`, `Press and hold`, `Select all images`, etc.) and CAPTCHA-iframe `src` substrings (`hcaptcha.com`, `recaptcha.net`, `cloudflare.com/cdn-cgi/challenge`).
2. On detection: **halt the entire run**, not just one session. Reason: CAPTCHA usually means anti-bot fired session-wide, and the safe read is to stop all browser-side automation.
3. Save the snapshot path; surface to the user with the path.
4. The user may solve the CAPTCHA manually in the visible Chromium window.
5. If solved, the user issues a `go` and the dispatcher re-snapshots the session to confirm the CAPTCHA is gone before resuming.
6. **Two CAPTCHA events on the same session within 24 hours** → the dispatcher refuses to drive that session for the rest of the day. Manual paste remains available.

The dispatcher has **no CAPTCHA solver, no third-party service integration, no human-in-the-loop CAPTCHA UI beyond the visible Chromium window**.

---

## Selector brittleness warnings

Selectors are documented in `~/AI-Agent-Setup/tools/council-dispatcher/selectors.md`. The dispatcher follows these rules to mitigate UI churn:

- **Always accessibility-text, never CSS/XPath.** Accessible names (`button` named `Send message`) change less than DOM classes.
- **Accept an OR-set of names.** Each agent's affordances accept multiple known labels; new variants get added to the OR-set without removing old ones.
- **Always re-snapshot before referencing.** Accessibility-tree `[ref=eXX]` IDs are scoped to one snapshot.
- **First-action snapshot before any click.** The pre-flight authentication check is what surfaces selector drift.
- **Fall back to manual when selectors fail.** Mode B is a convenience; a broken selector is not a critical failure.

If selectors drift on a specific session repeatedly, catalog the session in `~/AI-Agent-Setup/tools/council-dispatcher/REFUSING_SESSIONS.md` (file is created on first failure) and route that session manual until repaired.

---

## Session expiry handling

Per `~/AI-Agent-Setup/tools/council-dispatcher/browser-state.md`:

1. **Pre-flight every session every turn** — never trust a session to remain authenticated across turns.
2. **On detection mid-run:** halt that session only; mark `auth_required`; surface snapshot path.
3. **Recovery (user-side):**
   - Open Chrome with `--user-data-dir=~/AI-Agent-Setup/tools/browser-orchestration/profiles/<session>/`.
   - Log in normally.
   - Send one warm-up message.
   - Tell the dispatcher to retry.
4. **Never automate login.** Login UIs change frequently and have anti-bot defenses.

---

## Stop conditions (halt-the-run, summary)

| Condition | Action |
| --- | --- |
| User `abort` | Save state to `<run-folder>/state.json`; halt; print resume command |
| CAPTCHA on any session | Halt run; print snapshot path |
| Helix content in any packet/reply | Halt run; redact if needed; surface |
| Secret pattern in any reply | Halt session; redact captured text with `[REDACTED]`; surface |
| Forced browser update dialog | Halt; user updates Chrome |
| ≥2 rate-limit detections in same turn | Halt; back off ≥1 hour |
| Reply suggests destructive UI action | Halt; surface for human verdict |
| Power state change / sleep / lid close | Halt at next checkpoint; save state |
| Profile dir missing or corrupt at pre-flight | Halt that session only (others continue) |

Run-level halts always save `<run-folder>/state.json` so the user can resume from the last clean checkpoint without re-doing prior turns.

---

## Per-agent dispatch (compact reference)

### ChatGPT (`chat.openai.com`)

```
1. browser_navigate https://chat.openai.com
2. browser_snapshot → confirm auth (button "New chat" visible + no "Sign in")
3. browser_click <New chat>
4. browser_snapshot → confirm empty input
5. Compute packet_size_bytes = len(packet.encode("utf-8"))
   if packet_size_bytes <= 8192:
     browser_type <packet> into <chat input>
   else:
     write to <run-folder>/raw/turn<N>-chatgpt.staged.txt
     pbcopy < that file
     browser_click <chat input>           # focus
     browser_press_key "Meta+v"           # paste
6. browser_snapshot → confirm first 60 chars match
7. ★ CHECKPOINT B
8. (on `go`) browser_click <Send message>
9. browser_wait_for { textGone: "Stop generating" } OR poll
10. browser_snapshot → capture reply block
11. ★ CHECKPOINT C
12. Write trace artifact to <run-folder>/traces/turn<N>-chatgpt-trace.json
```

### Gemini (`gemini.google.com`)

```
1. browser_navigate https://gemini.google.com
2. browser_snapshot → confirm auth
3. browser_click <New chat>
4. (if packet flags Deep Research) browser_click <Deep Research toggle>; re-snapshot; confirm toggle on
5. packet-size route (same as ChatGPT): browser_type if ≤8 KB, else clipboard_paste
6. browser_snapshot → confirm first 60 chars match
7. ★ CHECKPOINT B
8. browser_click <Send message>
9. browser_wait_for { textGone: "Stop response" } OR poll
10. browser_snapshot → capture
11. ★ CHECKPOINT C
12. Write trace artifact to <run-folder>/traces/turn<N>-gemini-trace.json
```

### Grok (`grok.com`)

```
1. browser_navigate https://grok.com
2. browser_snapshot → confirm auth
3. browser_click <New Chat>
4. browser_click <chat input> (Grok's input is contenteditable; click first)
5. packet-size route: browser_type if ≤8 KB, else clipboard_paste (pbcopy + Meta+v)
6. browser_snapshot → confirm staging
7. ★ CHECKPOINT B
8. browser_click <Submit> (Grok's button is named "Submit", not "Send")
9. poll until snapshot stable for 5s OR 120s timeout
10. browser_snapshot → capture
11. ★ CHECKPOINT C
12. Write trace artifact to <run-folder>/traces/turn<N>-grok-trace.json
```

### Codex — manual

```
1. Print paste-block to user (same as /shared-council-room manual flow)
2. ★ CHECKPOINT D (this happens after all Mode B sessions complete)
3. User pastes Codex's reply back
4. Save to <run-folder>/turn<N>/codex.md
```

---

## Packet-size-aware dispatch routing (v1, binding)

Routing decision before every per-session staging step:

```
PACKET_SIZE_BYTES = len(packet.encode("utf-8"))

PACKET_SIZE_BYTES ≤ 8192  → dispatch_mode = browser_type
PACKET_SIZE_BYTES > 8192  → dispatch_mode = clipboard_paste
   (write packet → pbcopy → focus input → Meta+v → verify)

If browser_type staging snapshot shows truncation (input < expected by >5 chars):
   re-classify as packet_oversize → clear → re-dispatch via clipboard_paste
   record fallback_used = "browser_type→clipboard"

If clipboard_paste fails (no pbcopy, focus lost, post-paste verification fails):
   escalate to manual for this session
   record fallback_used = "clipboard→manual"
```

This routing applies to ChatGPT, Gemini, Grok identically. Codex always manual.

**Why 8 KB:** Phase 6 T2 empirically established that 39 KB packets exceed practical `browser_type` reliability. 8 KB is a conservative routing ceiling well below the failure point.

---

## Trace artifact contract (v1)

Every Checkpoint B → C arc emits one JSON to `<run-folder>/traces/<phase>-<target>-trace.json` matching the schema in `~/AI-Agent-Setup/tools/council-dispatcher/mode-b-flow.md` § Trace artifact schema. Required keys: `target`, `checkpoint_state`, `approval_state`, `dispatch_mode`, `packet_size_bytes`, `capture_status`, `fallback_used`, `failure_mode`, `timestamps`, `artifacts`. Traces are written on **success and failure** — failure traces are the highest-value observability signal.

---

## Output contract

```yaml
turn: 1 | 2
mode_b_used: yes
sessions:
  ChatGPT: { status: ok | unauthenticated | captcha | rate_limited | manual_fallback | packet_oversize | …, dispatch_mode: browser_type|clipboard_paste|manual, fallback_used: none|browser_type→clipboard|clipboard→manual, file: <path or null>, trace: <path or null> }
  Gemini:  { ... }
  Grok:    { ... }
codex: { status: ok, file: <path> }
checkpoints:
  A: <go|manual|abort>
  B: <go|submit X|edit X|abort>
  C: <go|edit X|skip X|abort>
  D: <paste_block_dispatched>
  E: <go|abort>
events: list[{ session, turn, flag, detail, snapshot_path, recovery_taken }]
```

Consumed by `/shared-council-room` synthesis stages 9a/9b/9c the same way manual mode is.

---

## Boundaries (binding)

- Does NOT install Playwright MCP, Autobrowse, or any dependency.
- Does NOT dispatch Codex via browser.
- Does NOT solve CAPTCHAs.
- Does NOT log in to any session.
- Does NOT modify any session's settings.
- Does NOT click `Send` without an explicit user `go` at checkpoint B.
- Does NOT run in headless mode.
- Does NOT touch Helix.
- Does NOT carry secrets.
- Does NOT modify the council protocol — only changes the dispatch transport.

---

## Related

- Workflow: `~/AI-Agent-Setup/.claude/workflows/council-auto-dispatch.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/shared-council-routing.md` — parent protocol skill
- Skill: `~/AI-Agent-Setup/.claude/skills/browser-session-routing.md` — transport mechanics
- Plan: [[16 - Council Auto-Dispatch Layer]] (in vault)
- Plan: [[17 - Obsidian Vault Git Plan]] — rollback substrate
- Sandbox: `~/AI-Agent-Setup/tools/council-dispatcher/`
- Log: [[04 - Installation Log]] § Phase 6a.2 entry
