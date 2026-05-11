# Failure modes

Ten enumerated failure flags (v1 added `packet_oversize`). Per-flag detection signal + dispatcher action + user-facing recovery.

Mirrors the failure-flag enum from [[14 - Webclaw Plan]] § Failure modes — same shape so the council can consume Webclaw artifacts and Mode B captures with the same downstream logic.

---

## Flag table

| Flag | Detection signal | Dispatcher action | User recovery |
| --- | --- | --- | --- |
| `ok` | Reply captured; word_count ≥ 50; no policy violations | Save normalized; advance | n/a |
| `auth_required` | Snapshot shows `Sign in` / `Log in` / `Continue with Google`/`Apple` | Halt this session; mark `unauthenticated`; surface | Re-log in via persistent profile dir; tell dispatcher to retry |
| `captcha` | Snapshot contains `Verify you are human` / `Are you a robot` / `Press and hold` / `Select all images` / iframe `src` matching `hcaptcha.com` or `recaptcha.net` or `cloudflare.com/cdn-cgi/challenge` | **Halt entire run.** Mark session `captcha`. Save snapshot path. **Never auto-solve.** | Solve CAPTCHA manually in the headed Chromium window; re-snapshot to confirm CAPTCHA is gone; tell dispatcher to retry. If CAPTCHA appears twice in 24h on the same session → manual mode for the rest of the day |
| `rate_limited` | Reply contains `rate limit` / `you've sent too many messages` / `try again later` / `too many requests` | Halt this session; mark `rate_limited`; back off ≥1 hour | Wait; retry later or use manual paste |
| `unparseable` | Reply word_count < 50 OR reply is empty | Surface as low-confidence; save anyway with `confidence: low` | User decides whether to re-prompt or accept thin reply |
| `timeout` | 120s elapsed without stream-end signal | Mark `timeout`; capture partial; surface | Manual paste fallback OR retry once |
| `staging_failed` | After typing, snapshot input text doesn't match first 60 chars of packet | One retry; if still mismatched, fall back to manual for this session | Paste prompt manually |
| `packet_oversize` | `len(packet.encode("utf-8")) > 8192` at dispatch time, OR `browser_type` snapshot shows truncation (input length < expected length by more than 5 chars) | Route to `clipboard_paste`; if pbcopy unavailable or paste verification fails, escalate to `manual`. Record `fallback_used` and `dispatch_mode` in trace. | None when fallback succeeds. If both clipboard and manual fail (no pbcopy + user can't paste), surface and halt this session |
| `policy_violation` | Captured reply contains a Helix token (`Helix`, `[sol]`, `[f2p]`, `[meta]`) OR a secret pattern (`sk-…`, `xai-…`, `AIza…`, AWS access keys) | Halt this session; **redact captured text** in saved file; mark `policy_violation`; surface | User reviews the redaction; decides next step |
| `network` | `browser_navigate` returns navigation error OR DNS / connection failure | Halt this session; mark `network`; surface | Check connectivity; manual fallback |

---

## CAPTCHA policy (binding, expanded)

**No solver. No bypass attempt. No retry within session.**

1. Detection trigger fires → dispatcher halts the whole run, not just one session. Reason: CAPTCHA usually means anti-bot fired session-wide, and the safest read is to stop all browser-side automation.
2. The dispatcher prints the snapshot path so the user can inspect what triggered it.
3. The user may solve the CAPTCHA manually in the visible Chromium window. If solved, the user tells the dispatcher to retry the same session's pre-flight.
4. A second CAPTCHA on the same session within 24 hours → the dispatcher refuses to drive that session for the rest of the day. Manual paste path remains available.
5. The 24h-sticky tracker is in-memory; not persisted across dispatcher restarts (out of scope for v0).

---

## Packet-oversize policy (v1, binding)

**8 KB ceiling for `browser_type` is a routing decision, not a hard limit.**

1. Pre-dispatch (Checkpoint B prep): compute `PACKET_SIZE_BYTES = len(packet.encode("utf-8"))`.
2. If `PACKET_SIZE_BYTES > 8192` → set `DISPATCH_MODE = "clipboard_paste"` from the start; do NOT attempt `browser_type` first.
3. If `PACKET_SIZE_BYTES <= 8192` → attempt `browser_type`, then snapshot the chat input and verify length. If verification fails by >5 chars → re-classify as `packet_oversize` and escalate to `clipboard_paste` with `fallback_used = "browser_type→clipboard"`.
4. If clipboard staging fails (pbcopy unavailable, paste verification fails, or focus issues) → escalate to `manual` with `fallback_used = "clipboard→manual"`.
5. The trace artifact MUST record the final `dispatch_mode`, `packet_size_bytes`, `fallback_used`, and `failure_mode` even when everything succeeds (`failure_mode: "ok"`).

`packet_oversize` is **not retried**. It is *routed*. Two distinct concepts.

---

## One-retry rule

A session-level failure (`auth_required`, `staging_failed`, `timeout`, `network`) gets **one** retry:

```
attempt 1 fails → wait 5s → browser_navigate fresh → snapshot
                            ↓
                         retry attempt 2
                            ↓
                         success → continue
                         failure → fall back to manual for this session
```

Two failures in the same turn for the same session → fall back to manual. No silent third retry.

`captcha`, `rate_limited`, and `policy_violation` are **never** retried automatically. They require user action.

---

## No-silent-fallback rule

Every failure is recorded in:

```
<run-folder>/shared_context.md  § Mode B events
```

with these fields:

- `session` (chatgpt | gemini | grok)
- `turn` (1 | 2)
- `flag` (one of the table above)
- `detail` (one line)
- `snapshot_path` (if relevant)
- `recovery_taken` (retry-once | manual-fallback | halt-run | none)

The user always sees failures at the next checkpoint. Mode B never silently degrades a session without surfacing it.

---

## Per-flag recovery flowchart

```
Failure detected
       │
       ▼
   classify → flag
       │
       ▼
┌──────┴───────┐
│              │
auto-retry    user-required
│              │
1 try only    print snapshot path
│              wait for user keyword
success → continue
fail → manual fallback for this session
       (others continue Mode B)
```

---

## What the dispatcher does NOT do

- Does NOT attempt to solve CAPTCHAs (no solver integration, no human-in-the-loop CAPTCHA UI beyond "you solve it in the visible window").
- Does NOT log in. `auth_required` always means the user re-authenticates manually.
- Does NOT retry rate-limited sessions within the same hour.
- Does NOT silently truncate replies. If word_count < 50, the reply is saved with `unparseable` flag set and surfaced.
- Does NOT redact partial replies when the full content is fine. Redaction only fires on `policy_violation`.
- Does NOT preserve any captured snapshot containing detected secret patterns to disk in plain form. Snapshots that match secret regex are written with the matching substring replaced by `[REDACTED]`.

---

## Related

- `mode-b-flow.md` — the flow this table guards
- `browser-state.md` — pre-flight that produces some of these flags
- `selectors.md` — what to do when selectors break
- [[14 - Webclaw Plan]] § Failure modes — same enum shape; the council consumes both
- [[16 - Council Auto-Dispatch Layer]] § Safe stop conditions — the cross-failure halt-the-run rules
