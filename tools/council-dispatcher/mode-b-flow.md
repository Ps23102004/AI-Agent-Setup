# Mode B assisted dispatch flow

Per-turn execution contract for the Mode B prototype. **Five binding checkpoints; no autonomous submit; manual fallback first-class.**

This document is the concrete realization of [[16 - Council Auto-Dispatch Layer]] § Mode B assisted flow.

---

## Per-turn sequence

```
Council moderator reaches a dispatch step (Turn 1 or Turn 2 of /shared-council-room)
│
▼
[Checkpoint A] — Pre-flight ack
   Claude prints: "About to drive Mode B for: <agent list>. Codex stays manual.
                   Type `go` to proceed, `manual` for all-manual, `abort` to halt."
   Wait for user.
│
▼
[Session-health check, per agent]
   For each agent in (ChatGPT, Gemini, Grok):
     browser_tabs list
     browser_navigate <session home URL>  (or switch to existing tab)
     browser_snapshot
     Check for authenticated affordance:
       ChatGPT: "New chat" button OR user avatar in nav
       Gemini : "New chat" sidebar entry OR user avatar
       Grok   : "New chat" button OR account icon
     If snapshot shows "Sign in" / "Continue with Google" / "Log in" → mark unauthenticated; fall back to manual for THIS session only
│
▼
[Checkpoint B] — Submit gate (binding)
   For each authenticated agent:
     Open a new chat in the session
     browser_type the packet into the chat input (or clipboard-paste if >8 KB)
     Special: if packet asks for Gemini Deep Research, click the toggle first; confirm via snapshot
     DO NOT click Send yet.
   Claude prints: "Prompts staged in <N> sessions. Showing one-line summary per session:
                   1. ChatGPT — <first 60 chars>
                   2. Gemini  — <first 60 chars>
                   3. Grok    — <first 60 chars>
                   Type `go` to submit all, `submit <agent>` to submit one,
                   `edit <agent>` to re-stage, `abort` to halt."
   Wait for user.
│
▼
[Submit + capture, per agent in submit list]
   For each agent:
     browser_click <send button>
     browser_wait_for { textGone: "Stop generating" } OR poll snapshot every 2s until stable for 5s OR 120s hard timeout
     browser_snapshot → capture the assistant message block
     Normalize: strip nav chrome, preserve markdown structure
     Save raw to <run-folder>/raw/<turn>-<agent>.txt
     (Do NOT save normalized yet — wait for checkpoint C)
│
▼
[Checkpoint C] — Save-reply gate
   For each captured reply:
     Print one-line summary + length
   Claude prints: "Captured <N> replies. Showing summaries.
                   Type `go` to save all, `edit <agent>` to paste replacement,
                   `skip <agent>` to drop this session's reply, `abort` to halt."
   Wait for user.
│
▼
[Save normalized replies]
   For each accepted reply:
     Save to <run-folder>/turn1-or-2/<agent>.md
│
▼
[Codex paste-block — manual, as usual]
   Claude prints Codex packet
   Wait for user paste-back
│
▼
[Checkpoint E — turn advance]
   "Turn <N> complete. Type `go` to advance to next turn or `abort`."
   Wait for user.
```

Checkpoint D from Plan 16 collapses into the Codex paste-block step here (it's the same gate — "all browser sessions done, dispatch Codex manually now").

---

## Vocabulary (single-keyword commands the user can type at any checkpoint)

| Keyword | Meaning |
| --- | --- |
| `go` | Proceed |
| `manual` | Fall back to manual paste mode for this turn |
| `manual <agent>` | Fall back for one agent only |
| `skip <agent>` | Mark this agent `unavailable` for this turn |
| `edit <agent>` | Replace captured text via paste-back for one agent |
| `submit <agent>` | At checkpoint B, submit only one agent's pre-staged prompt |
| `abort` | Halt the run entirely (state saved to `runs/<run-id>/state.json`) |

The dispatcher never proceeds past a checkpoint without one of these keywords. There is no implicit timeout that auto-proceeds.

---

## What this flow guarantees

- **No autonomous submit.** Checkpoint B is binding; without `go` the prompt sits staged in the chat input forever.
- **No silent capture replacement.** Checkpoint C is binding; raw captures land on disk before any normalization, so the user can audit later.
- **Manual fallback per session.** Any session that fails its pre-flight degrades to manual paste while the others continue Mode B.
- **No headless mode.** Headed Chromium throughout; the human watching the screen IS the override.
- **Helix exclusion at the packet boundary.** The workflow pre-flights packets before this dispatcher ever sees them; the dispatcher itself does a belt-and-suspenders re-scan.

---

## What this flow does NOT do

- It does not log in to anything. If a session is unauthenticated, the dispatcher halts that session and surfaces to the user.
- It does not solve CAPTCHAs. See `failure-modes.md`.
- It does not retry past one failure. One re-attempt per session per turn; second failure → manual fallback for that session.
- It does not modify the council protocol. The brief / shared_context.md / template contracts from [[12 - Shared Council Room Protocol]] are unchanged.
- It does not touch Codex CLI. Codex stays manual end-to-end.

---

## Packet-size-aware dispatch routing (v1)

The dispatcher chooses how to write the packet into the chat input based on **packet size in bytes** (measured on the UTF-8 encoded packet string, not on a markdown-stripped or rendered version).

```
PACKET_SIZE_BYTES = len(packet.encode("utf-8"))

if PACKET_SIZE_BYTES <= 8192:                  # 8 KB ceiling
    DISPATCH_MODE = "browser_type"
    → browser_click <chat input ref>
    → browser_type element=<chat input> text=<packet>   (no submit=true)
else:
    DISPATCH_MODE = "clipboard_paste"
    → write packet to <run-folder>/raw/<turn>-<agent>.staged.txt
    → pbcopy < <run-folder>/raw/<turn>-<agent>.staged.txt
    → browser_click <chat input ref>             (focus)
    → browser_press_key key="Meta+v"             (macOS paste)
        OR fallback:
    → browser_evaluate function=`async () => {
         const data = await navigator.clipboard.readText();
         const el = document.activeElement;
         if (el && (el.isContentEditable || el.tagName === 'TEXTAREA')) {
           document.execCommand('insertText', false, data);
         }
       }`
    → browser_snapshot to verify staging
```

**Why 8 KB:**
- Empirically derived during Phase 6 T2: 39 KB packets exceeded the practical `browser_type` ceiling and had to fall back to manual paste. A conservative 8 KB headroom keeps `browser_type` reliable on every target chat input observed so far (ChatGPT, Gemini, Grok), well below the failure point.
- The ceiling is a *routing decision*, not a hard limit. If a `browser_type` dispatch within the ceiling still appears truncated at Checkpoint B (verify by snapshotting the staged input), the dispatcher must:
  1. Clear the input.
  2. Re-dispatch via `clipboard_paste` with `fallback_used = "browser_type→clipboard"`.
  3. Re-snapshot to verify full staging.
  4. If clipboard staging also fails verification → escalate to `manual`.

**Failure escalation order** (binding, in this exact order):
1. `browser_type` (small packet) — fails verification →
2. `clipboard_paste` — fails verification or pbcopy unavailable →
3. `manual` (print packet, ask user to paste, wait at Checkpoint B)

The dispatcher records which rung was reached in the trace artifact's `fallback_used` field.

---

## Clipboard fallback — operational notes

- **pbcopy is macOS-only.** Linux/WSL hosts will not have it. If `pbcopy` is unavailable, skip to manual fallback for that session.
- **Clipboard contents become sensitive surface area.** Treat clipboard like a temporary stage — after Checkpoint B `go`, the clipboard may still hold the packet; do not assume it has been cleared.
- **Focus is required before paste.** A blind `browser_press_key "Meta+v"` without first focusing the chat input via `browser_click` will paste into nowhere. Always click the input ref first.
- **Verify staging after paste.** Always `browser_snapshot` after the paste step and confirm the chat input contains the expected first/last 60 chars of the packet. This is the analogue of "staged-prompt one-line summary" in Checkpoint B for `browser_type` dispatch.

---

## Trace artifact schema (per dispatch)

Every Checkpoint B → C arc (whether browser_type, clipboard_paste, or manual) emits one trace JSON per target per turn into `<run-folder>/traces/<phase>-<target>-trace.json`.

```json
{
  "schema_version": "mode-b-v1-trace.0",
  "run_id": "<run-folder name>",
  "phase": "smoke-before | smoke-after | turn1 | turn2 | failure-path-N | dry-run",
  "target": "chatgpt | gemini | grok | codex",
  "checkpoint_state": "A | B | C | D | E",
  "approval_state": "go | abort | skip | edit | manual",
  "approval_source": "<free-form: 'live user @ checkpoint B', 'pre-approved-batch', etc.>",
  "dispatch_mode": "browser_type | clipboard_paste | manual",
  "packet_size_bytes": <int>,
  "packet_size_threshold_bytes": 8192,
  "capture_status": "captured | partial | missing | error",
  "fallback_used": "none | browser_type→clipboard | →manual | clipboard→manual",
  "failure_mode": "ok | packet_oversize | manual_required | auth_required | captcha | stale_session | input_truncated | submit_button_missing | stream_timeout | partial_capture | interrupted",
  "timestamps": {
    "staged": "<ISO8601 UTC>",
    "submitted": "<ISO8601 UTC | null if not submitted>",
    "captured": "<ISO8601 UTC | null if not captured>"
  },
  "artifacts": {
    "reply_md": "<relative path from run-folder | null>",
    "raw_snapshot": "<relative path from run-folder | null>"
  },
  "notes": "<one-line operator note, optional>"
}
```

**Required fields:** all keys above (use `null` where not applicable). The trace MUST be written even on failure — failed dispatches are the most important traces to keep.

See `failure-modes.md` for the canonical `failure_mode` enum (10 flags as of v1).

---

## Related

- Plan: [[16 - Council Auto-Dispatch Layer]] (in vault)
- Sandbox docs: `browser-state.md`, `selectors.md`, `failure-modes.md`
- Workflow: `~/AI-Agent-Setup/.claude/workflows/council-auto-dispatch.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/council-auto-dispatch.md`
- Exit test: `v1-exit-test.md`
