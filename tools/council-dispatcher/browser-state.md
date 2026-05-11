# Browser-state contract

How the Mode B dispatcher establishes, verifies, and recovers session health for ChatGPT, Gemini, and Grok.

---

## Profile directories (binding)

Per [[10 - Browser Session Orchestration Plan]] § Phase 5b, profile dirs live at:

| Session | Profile dir |
| --- | --- |
| ChatGPT | `~/AI-Agent-Setup/tools/browser-orchestration/profiles/chatgpt/` |
| Gemini  | `~/AI-Agent-Setup/tools/browser-orchestration/profiles/gemini/` |
| Grok    | `~/AI-Agent-Setup/tools/browser-orchestration/profiles/grok/` |
| Claude  | `~/AI-Agent-Setup/tools/browser-orchestration/profiles/claude/` *(optional; not used by this dispatcher)* |

These dirs hold per-session cookies + local storage. **Never share profile dirs across sessions.** Never write a profile dir into any council run folder or vault note.

The dispatcher does NOT create these dirs. They're scaffolded once (Phase 5b) and re-used.

---

## Session-health pre-flight (every turn, every session)

The dispatcher executes this per session before any send:

```
browser_tabs list                    # discover any existing tabs
browser_navigate <session home URL>  # open in same browser (Playwright MCP shares profile across same browser process)
browser_snapshot                     # capture accessibility tree
```

It then **string-matches** against the rendered snapshot:

| Session | Authenticated signal (positive) | Unauthenticated signal (negative) |
| --- | --- | --- |
| ChatGPT | `"New chat"` button visible + user avatar | `"Sign in"` / `"Log in"` / `"Continue with Google"` / `"Continue with Apple"` |
| Gemini  | `"New chat"` sidebar entry + Google account chip | `"Sign in"` / `"Sign in to Google"` |
| Grok    | `"New Chat"` button + account chip | `"Sign in"` / `"Log in to X"` |

Logic:

- Positive signal present **and** negative signal absent → `authenticated` ✅
- Negative signal present (regardless of positive) → `unauthenticated` ❌ → fall back to manual for this session
- Neither signal present → `unknown` ⚠ → halt that session; surface snapshot to user

The dispatcher never tries to log in. If `unauthenticated`, the user re-logs in manually (instructions below) and the dispatcher retries the pre-flight.

---

## Re-authentication procedure (user-side, manual)

When a session is `unauthenticated`:

1. Open Chrome with the affected profile dir manually:
   ```bash
   open -a "Google Chrome" --args --user-data-dir=~/AI-Agent-Setup/tools/browser-orchestration/profiles/<session>/
   ```
   *(Note: macOS may refuse this if Chrome is already running with a different profile. Quit Chrome first or use Chrome's profile menu.)*
2. Navigate to the session's home URL.
3. Complete the login UI normally (password, 2FA, etc.).
4. Send one warm-up message (e.g., "hi"). Confirm a reply arrives.
5. Close the warm-up tab (do NOT log out).
6. Tell the dispatcher to retry.

The dispatcher **never** automates step 3. Login UIs change frequently and carry anti-bot defenses; programmatic login risks burning the profile.

---

## Mid-run expiry handling

Sessions can expire mid-run:
- Gemini sessions: ~1–2 weeks of inactivity.
- ChatGPT sessions: longer; rotate on password change or 2FA event.
- Grok sessions: tied to X login; can expire from concurrent-device limits.

**Detection:** every Mode B send re-snapshots the post-send page **before** waiting for stream completion. If the snapshot shows the sign-in form (expired session), the dispatcher:

1. Halts that session immediately.
2. Marks `failure_mode: auth_required`.
3. Saves the snapshot path for user review.
4. Surfaces at the next checkpoint.

The expired session is `unavailable` for the rest of the current run. Other sessions continue Mode B.

---

## Browser process isolation

- The dispatcher runs against **the same Playwright MCP-managed browser process** that the rest of the AI Operating System uses. No private windows, no incognito, no headless.
- The dispatcher does NOT install Chromium versions or update Playwright. Playwright MCP ships with its own bundled browser per its install (Phase 5b in [[04 - Installation Log]]).
- One tab per session per run. Mode B refuses to open a second concurrent chat in the same session.

---

## Tab management

- The dispatcher uses `browser_tabs list` before opening a new session to detect already-open tabs. It re-uses existing tabs when present.
- New chats within an existing session open via the session's UI (`browser_click` on `New chat` button), not via `browser_navigate` to a fresh URL — this preserves any per-account state the session expects.
- The dispatcher does NOT close tabs the user opened manually.

---

## Stale-snapshot guard

Playwright MCP `browser_snapshot` returns the accessibility tree at the moment of capture. If a session has long-running activity (streaming reply, lazy-loaded suggestions), consecutive snapshots may differ. The dispatcher:

- Takes a fresh snapshot before every meaningful action.
- Does NOT cache snapshot references across actions. Every `browser_click` / `browser_type` re-snapshots first.
- Resolves accessibility-tree `[ref=eXX]` references in the snapshot most recently taken.

---

## Related

- `mode-b-flow.md` — per-turn sequence
- `selectors.md` — per-agent accessibility affordances
- `failure-modes.md` — what to do when health checks fail
- [[10 - Browser Session Orchestration Plan]] — profile-dir contract
- [[16 - Council Auto-Dispatch Layer]] — § Browser-session strategy
