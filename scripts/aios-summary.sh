#!/usr/bin/env bash
# aios-summary.sh -- one-command AI OS state summary for fresh-session recovery.
# Pass-through composition: runs four Phase 3B helpers in order, no output mutation.
# Read-only. bash 3.2 compatible. Exit 0 always.

SCRIPTS="$HOME/AI-Agent-Setup/scripts"

printf '== aios-summary (%s) ==\n' "$(date '+%Y-%m-%d %H:%M:%S')"

printf '\n-- workstate --\n'
bash "$SCRIPTS/workstate.sh"

printf '\n-- phase-state --\n'
bash "$SCRIPTS/phase-state.sh"

printf '\n-- last-3-entries --\n'
bash "$SCRIPTS/last-3-entries.sh"

printf '\n-- open-phase-notes --\n'
bash "$SCRIPTS/open-phase-notes.sh"

exit 0
