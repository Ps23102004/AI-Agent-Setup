#!/usr/bin/env bash
# phase-state.sh — print Phase 2 / 3A / 3B state-file paths and presence.
#
# Read-only. No mutation. No installs. No shell-rc edits.
# Exit 0 regardless of presence (status display, not a CI gate).

set -u

VAULT="$HOME/AI-Brain/Obsidian-Vault"
SETUP="$HOME/AI-Agent-Setup"

check() {
  local rel="$1"
  local abs="$2"
  if [ -e "$abs" ]; then
    printf '  [x] %s\n' "$rel"
  else
    printf '  [ ] %s (missing)\n' "$rel"
  fi
}

printf '== phase-state (%s) ==\n' "$(date '+%Y-%m-%d %H:%M:%S')"

printf 'vault state docs:\n'
check "AI Setup/Phase 2 Final State.md"   "$VAULT/AI Setup/Phase 2 Final State.md"
check "AI Setup/Phase 3A Final State.md"  "$VAULT/AI Setup/Phase 3A Final State.md"
check "AI Setup/04 - Installation Log.md" "$VAULT/AI Setup/04 - Installation Log.md"

printf 'scripts:\n'
check "AI-Agent-Setup/scripts/workstate.sh"          "$SETUP/scripts/workstate.sh"
check "AI-Agent-Setup/scripts/last-3-entries.sh"     "$SETUP/scripts/last-3-entries.sh"
check "AI-Agent-Setup/scripts/vault-xlink-audit.py"  "$SETUP/scripts/vault-xlink-audit.py"
check "AI-Agent-Setup/scripts/gitnexus-preflight.sh" "$SETUP/scripts/gitnexus-preflight.sh"

printf 'templates:\n'
check "AI-Agent-Setup/templates/codex-review-packet.md"       "$SETUP/templates/codex-review-packet.md"
check "AI-Agent-Setup/templates/phase3a-session-bootstrap.md" "$SETUP/templates/phase3a-session-bootstrap.md"
