# Selectors

Per-agent accessibility-tree affordances the Mode B dispatcher relies on. **Accessibility-text matches, NOT CSS/XPath** — accessibility text is more stable across UI redesigns than DOM structure.

⚠️ **Brittleness warning:** these selectors are best-effort as of 2026-05-11 (re-verified during Phase 6b.2 cleanup). AI chat UIs change frequently. The dispatcher's first action in every turn is a snapshot-based authentication check (`browser-state.md`); a snapshot mismatch is the signal that selectors drifted, not a silent failure.

---

## ChatGPT (`chat.openai.com`)

**Authenticated home page:**
- Has: button with accessible name `New chat`
- Has: user avatar in top-right (image with alt text or `aria-label`)
- Lacks: button with accessible name `Sign in`, `Log in`, `Continue with Google`, `Continue with Apple`

**Chat input affordance:**
- Editable textbox with accessible name `Chat with ChatGPT` (verified 2026-05-11)
- DOM target: `div#prompt-textarea` with `contenteditable="true"` (verified 2026-05-11)
- Historical accepted names (still in OR-set for older builds): `Send a message`, `Ask anything`, `Message ChatGPT…`
- Placeholder paragraph shown when empty: `Ask anything`

**Send button:**
- Button with `data-testid="send-button"` and accessible name `Send prompt` (verified 2026-05-11)
- Historical accepted names (still in OR-set for older builds): `Send message`, `Send`
- Often appears only after the input is non-empty.

**Stream-end signal:**
- Button with accessible name `Stop generating` is present while streaming; disappears when complete.
- Alternate `data-testid="stop-button"` observed on some builds (verified 2026-05-11; not seen in this snapshot since chat was idle).

**Per-message affordances after capture:**
- Each assistant message has accessible name `ChatGPT said` (in heading) followed by the message body
- Action buttons: `Copy`, `Good response`, `Bad response`, `Read aloud`, `Edit in canvas`

---

## Gemini (`gemini.google.com`)

**Authenticated home page:**
- Has: button with accessible name `New chat` in sidebar
- Has: link/button labeled `Google Account: <name> (<email>)` somewhere
- Lacks: `Sign in to Google` or `Sign in`

**Chat input affordance:**
- Editable textbox with accessible name `Enter a prompt for Gemini` (verified 2026-05-11)
- DOM target: `rich-textarea` custom element containing `[contenteditable="true"].ql-editor` (verified 2026-05-11)
- Historical accepted names (still in OR-set): `Ask Gemini`
- The textbox is wrapped in a custom element; check both `[role=textbox]` and the inner `.ql-editor` contenteditable.

**Send button:**
- Button with accessible name `Send message`
- Disabled when the input is empty.

**Deep Research toggle:**
- Sometimes appears as a `Tools` button → opens a panel → `Deep Research` toggle
- Sometimes appears directly as a chip next to the input
- The dispatcher checks both locations on each pre-flight.

**Stream-end signal:**
- Button with accessible name `Stop response` while streaming; disappears when complete.

**Per-message affordances:**
- Reply heading: `Gemini said`
- Action buttons: `Copy`, `Good response`, `Bad response`, `Redo`, `Show more options`

---

## Grok (`grok.com` or `x.com/i/grok`)

**Authenticated home page:**
- Has: button with accessible name `New Chat` (capital C)
- Has: account chip with the user's avatar + handle
- Lacks: any "Sign in" CTA

**Chat input affordance:**
- DOM target: `[data-testid="chat-input"] [contenteditable="true"]` (verified 2026-05-11 during Phase 6b.1 dry run — **this is the canonical target**)
- The outer `[data-testid="chat-input"]` is a wrapper `<div>` — Playwright's `fill()` rejects it with *"Element is not an <input>, <textarea>, <select> or [contenteditable]"*. Always target the inner contenteditable.
- Placeholder text shown when empty: `What do you want to know?` (no `aria-label` on the contenteditable itself)
- Grok's input is a contenteditable div, not a `<textarea>`. `browser_type` works **only on the inner contenteditable**, not the wrapper. Click the input first; if `fill()` fails, fall back to `browser_evaluate` with `document.execCommand('insertText', false, text)` (this is the same paste-step used by the clipboard fallback path).

**Send button:**
- Button with accessible name `Submit` (NOT "Send")
- Note: not observed in the 2026-05-11 re-verification snapshot because the input was empty; doc retained pending fresh-chat verification.

**Stream-end signal:**
- No explicit "stop generating" button label in some versions; fall back to "snapshot stable for 5s" detection.

**Per-message affordances:**
- Action buttons: `Copy`, `Create share link`, `Like`, `Dislike`, `Regenerate`, `More actions`

---

## Pre-send confirmation pattern

After the dispatcher types/pastes a prompt, before clicking send, it confirms staging via snapshot:

```
1. browser_snapshot
2. Read the chat input's text content
3. First 60 chars match the packet's first 60 chars?
4. If yes → staged successfully → enter checkpoint B
5. If no  → typing/paste failed → re-snapshot, retry once, then fall back to manual for this session
```

This catches the common failure mode where `browser_type` lands keystrokes in the wrong focused element.

---

## Brittleness mitigation rules

1. **Always re-snapshot before referencing an element.** Accessibility-tree `[ref=eXX]` IDs are scoped to one snapshot. Stale refs cause cryptic failures.
2. **Prefer accessible names over CSS classes.** Tailwind-style randomized classes change with every deploy; accessible names change slowly.
3. **Accept multiple candidate labels.** Each agent's input/button accepts an OR-set of accessible names; new UI strings get added to the OR-set without breaking existing matches.
4. **Catalog refusing sessions.** If a session selector breaks repeatedly, add it to `~/AI-Agent-Setup/tools/council-dispatcher/REFUSING_SESSIONS.md` (file doesn't exist yet; create on first failure).
5. **Manual fallback is always available.** A broken selector → fall back to manual paste for that session and proceed. Mode B is a convenience, not a critical path.

---

## Drift log (2026-05-11 — Phase 6b.1 / 6b.2 verification)

| Session | Field | Old (per pre-v1 doc) | New (verified 2026-05-11) |
| --- | --- | --- | --- |
| ChatGPT | Input accessible name | `Send a message` / `Ask anything` / `Message ChatGPT…` | `Chat with ChatGPT` |
| ChatGPT | Input DOM target | (not recorded) | `div#prompt-textarea` (`contenteditable="true"`) |
| ChatGPT | Send button | accessible name `Send message` / `Send` | accessible name `Send prompt`, `data-testid="send-button"` |
| Gemini  | Input accessible name | `Ask Gemini` / `Enter a prompt for Gemini` | `Enter a prompt for Gemini` (Ask Gemini retained in OR-set) |
| Gemini  | Input DOM target | (not recorded) | `rich-textarea` > `[contenteditable="true"].ql-editor` |
| Gemini  | Send button | accessible name `Send message` | `Send message` (UNCHANGED) |
| Grok    | Input DOM target | (not recorded — only placeholder text was documented) | `[data-testid="chat-input"] [contenteditable="true"]` (NEW canonical target) |
| Grok    | Send button | accessible name `Submit` | UNCHANGED (not re-verified in this snapshot — input was empty) |

Old names remain in the dispatcher's OR-set; new names are added rather than replacing, per § Brittleness mitigation rules #3.

---

## Related

- `browser-state.md` — session-health pre-flight
- `failure-modes.md` — what to do when selectors fail
- `mode-b-flow.md` — per-turn flow
- [[10 - Browser Session Orchestration Plan]] § Risks — browser-update + anti-bot drift
- [[16 - Council Auto-Dispatch Layer]] § Risks — selector brittleness as a known v0 risk
