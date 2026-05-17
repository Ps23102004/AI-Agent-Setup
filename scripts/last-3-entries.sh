#!/usr/bin/env bash
# last-3-entries.sh — print the top three Decision Record headings from
# the Phase 2/3A installation log (newest-on-top by log convention).
#
# Read-only. No mutation. No installs. No shell-rc edits.
#
# LOG path is overridable via the LOG environment variable (useful for
# testing and for vault-relocation scenarios).
#
# Exit codes:
#   0  at least one matching heading printed
#   1  log exists but contains no matching headings (grep convention)
#   2  log file missing

set -u

LOG="${LOG:-$HOME/AI-Brain/Obsidian-Vault/AI Setup/04 - Installation Log.md}"

if [ ! -f "$LOG" ]; then
  printf 'install log not found: %s\n' "$LOG" >&2
  exit 2
fi

grep -E -m 3 '^### 2[0-9]{3}-' "$LOG"
