# Browser Orchestration — Sandbox

Project-local sandbox for **stage 5b** of the browser-session orchestration layer (see `AI Setup/10 - Browser Session Orchestration Plan.md`).

Holds the **persistent Chromium profiles** that Playwright MCP uses to drive logged-in chat sessions (ChatGPT, Gemini, Grok/X, optionally Claude.ai).

**No API keys.** **No cloud accounts.** **No Helix.** Just on-disk browser profile dirs scoped per AI session.

---

## Layout

```
~/AI-Agent-Setup/tools/browser-orchestration/
├── README.md           ← this file
├── .gitignore          ← profiles/, notes/, runs/, __pycache__/ ignored
└── profiles/
    ├── chatgpt/        ← Chromium user-data-dir for chat.openai.com
    ├── gemini/         ← Chromium user-data-dir for gemini.google.com
    ├── grok/           ← Chromium user-data-dir for x.com/i/grok
    └── claude/         ← Chromium user-data-dir for claude.ai
```

Each profile dir is a self-contained Chromium user-data-dir. Cookies, localStorage, IndexedDB, and any logged-in session state live inside. **The dirs are gitignored.** They are sensitive artifacts; treat them like credentials.

---

## Prerequisites (handled by you, not by Claude)

1. **`~/.claude.json` mcpServers block** must contain a `playwright` entry:
   ```json
   "playwright": {
     "command": "npx",
     "args": ["-y", "@playwright/mcp@latest"]
   }
   ```
   (See `AI Setup/04 - Installation Log.md` Phase-5b entry for the exact diff.)

2. **Restart Claude Code** after editing `~/.claude.json`. First MCP start downloads Playwright + Chromium (~150 MB).

3. **Verify the MCP server is up** in the new Claude Code session — `mcp__playwright__*` tools should appear in the deferred tool list.

---

## Manual login step (one-time per session)

Each profile dir starts empty. To populate it with a logged-in session, **do this once per AI**:

```bash
# Replace <session> with chatgpt | gemini | grok | claude
~/AI-Agent-Setup/tools/browser-orchestration/login.sh <session>
```

This script does not exist yet — until it does, the equivalent manual sequence is:

1. Open a fresh Chrome window with the profile dir:
   ```bash
   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
     --user-data-dir="$HOME/AI-Agent-Setup/tools/browser-orchestration/profiles/chatgpt"
   ```
2. Navigate to the AI's URL:
   - ChatGPT → `https://chat.openai.com`
   - Gemini → `https://gemini.google.com`
   - Grok → `https://x.com/i/grok`
   - Claude → `https://claude.ai`
3. Log in normally. Solve any 2FA / CAPTCHA challenge yourself.
4. Open one new chat and send a single test message ("hello") to warm the session.
5. Close the browser window. The session cookies persist in the profile dir.

Repeat for each AI you want orchestrated. **Never share a profile dir between two AIs** — keep them strictly per-session.

---

## How Playwright MCP uses these profiles

When Claude calls `mcp__playwright__browser_navigate` (or similar) after the workflow chooses semi-auto mode, the MCP server can be told to launch Chromium with `--user-data-dir=<this profile dir>`. The browser comes up already logged in, and the per-session selectors in `browser-session-routing` skill take over.

Configuration of which profile maps to which session lives in the per-session prompts under (future) `prompts/<session>.md`. Until those exist, the workflow runs in **manual mode** even with Playwright MCP installed.

---

## Safety rules (binding)

1. **Headed only against logged-in AI chats.** Never run Playwright MCP headless on these sessions — headless is anti-bot detection bait.
2. **One tab, one chat at a time per session.** Hard cap: ≤ 30 messages per session per hour. No parallel hammering.
3. **CAPTCHA / rate-limit / anti-bot interstitial → halt.** Never attempt to solve. Surface to user.
4. **Session-health check before every run.** Load the home page, look for the "new chat" affordance. If unauthenticated → halt and ask the user to re-log in.
5. **No destructive UI actions.** Read + send-in-new-chat only. No deleting chats, changing settings, or DMing other users.
6. **No syncing or backing up `profiles/`.** Profile dirs contain session cookies. Excluded from iCloud, Time Machine for `~/AI-Agent-Setup/` if possible, any other sync tool. Disk encryption on.
7. **Helix never enters context.** Workflow halts if a Helix path appears in any packet.

---

## Reversal

To uninstall stage 5b:

```bash
# 1. Edit ~/.claude.json — remove the "playwright" block from mcpServers.
#    Restore from backup if needed: cp ~/.claude.json.bak.20260511-phase5b ~/.claude.json
# 2. Optionally remove this directory and the profiles:
rm -rf ~/AI-Agent-Setup/tools/browser-orchestration
# 3. Restart Claude Code.
```

Nothing else persists. No global installs are made; `npx` cache stays under `~/.npm` but can be cleaned with `npx clear-npx-cache` if desired.

---

## Related

- `AI Setup/10 - Browser Session Orchestration Plan.md` — architecture, per-AI flows, risks.
- `AI Setup/11 - Future Automation Layers.md` — sequencing of Webclaw / Autobrowse / RuFlo / Octogent / Pulse.
- `~/AI-Agent-Setup/.claude/workflows/browser-ai-routing.md` — 7-step rule sequence.
- `~/AI-Agent-Setup/.claude/skills/browser-session-routing.md` — invocation mechanics.
- `AI Setup/04 - Installation Log.md` — Phase 5b install entry.
