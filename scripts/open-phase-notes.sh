#!/usr/bin/env bash
# open-phase-notes.sh -- print canonical Phase 2 / 3A / 3B session-recovery notes.
# Read-only status display. bash 3.2 compatible. Exit 0 always.

VAULT_ROOT="$HOME/AI-Brain/Obsidian-Vault"
VAULT_NAME="Obsidian-Vault"

urlencode_spaces() {
  printf '%s' "$1" | sed 's/ /%20/g'
}

note() {
  local label="$1"
  local rel="$2"
  local abs="$VAULT_ROOT/$rel"
  local enc
  enc=$(urlencode_spaces "$rel")
  if [ -e "$abs" ]; then
    printf '  [x] %s\n' "$label"
  else
    printf '  [ ] %s (missing)\n' "$label"
  fi
  printf '      path: %s\n' "$abs"
  printf '      uri:  obsidian://open?vault=%s&file=%s\n' "$VAULT_NAME" "$enc"
}

printf '== open-phase-notes (%s) ==\n' "$(date '+%Y-%m-%d %H:%M:%S')"

printf '\nPhase 2 notes:\n'
note "Phase 2 Final State"         "AI Setup/Phase 2 Final State.md"
note "Phase 2 Operator Quickstart" "AI Setup/Phase 2 Operator Quickstart.md"

printf '\nPhase 3A notes:\n'
note "Phase 3A Final State" "AI Setup/Phase 3A Final State.md"
note "Phase 3A Startup"     "AI Setup/Phase 3A Startup.md"

printf '\nPhase 3B notes:\n'
note "Installation Log (live record)" "AI Setup/04 - Installation Log.md"

printf '\nHub:\n'
note "AI Operating System Hub" "AI Setup/00 - AI Operating System Hub.md"

exit 0
