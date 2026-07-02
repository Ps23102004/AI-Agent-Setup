---
description: Inspect and control the Hermes (OpenClaw) local gateway
argument-hint: [status | logs | open | restart]
---

Hermes (OpenClaw) gateway control. Action: $ARGUMENTS  (default: status)

## Steps
1. Run `openclaw-local $ARGUMENTS` (subcommands: `status`, `logs`, `open`,
   `restart`).
2. For **status**: report gateway HTTP state, launchd state, and the global CLI
   version. The gateway runs on `:18789` from the vendored `dist/` build.
3. For **logs**: scan for errors — crash-loops, missing dependencies, auth
   failures — and summarize the root cause.
4. `restart` restarts a live service. Confirm with the user before running it
   unless they explicitly asked to restart.

## Known state
- The `imessage` provider may crash-loop until macOS Full Disk Access is granted
  to the gateway — that is a manual System Settings grant by the user.
- The global `openclaw` CLI may lag the config version; upgrade is a separate
  install step (`openclaw update`).
- Only the `imessage` channel exists — there is no WhatsApp channel configured
  or implemented anywhere in this repo or the vendored gateway config.

Do not edit `~/.openclaw/openclaw.json` without explicit user approval.
