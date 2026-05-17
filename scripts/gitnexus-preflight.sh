#!/usr/bin/env bash
# gitnexus-preflight.sh — read-only GitNexus pre-flight check.
#
# Verifies gitnexus is available, prints the indexed-repo list and the
# current repo's status if invoked from inside one. Optionally runs
# impact on a symbol. Never modifies the index. No mutation.
#
# Exit 0 on success. Exit 2 if gitnexus is unavailable.
#
# Usage:
#   gitnexus-preflight.sh             # generic check
#   gitnexus-preflight.sh <symbol>    # also runs impact on <symbol>
#                                     # for the current repo

set -u

if ! command -v gitnexus >/dev/null 2>&1; then
  cat >&2 <<'EOF'
GitNexus unavailable — stop and ask operator unless docs-only / metadata-only
low-risk path is justified per Operational Rules section 2.
EOF
  exit 2
fi

printf '== gitnexus version ==\n'
gitnexus --version 2>/dev/null | head -n1

printf '\n== indexed repos ==\n'
gitnexus list 2>/dev/null || printf '(no repos indexed)\n'

if git -C . rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  printf '\n== status (current repo) ==\n'
  gitnexus status 2>/dev/null || printf '(gitnexus status failed — current repo may not be indexed)\n'

  if [ $# -ge 1 ]; then
    sym="$1"
    printf '\n== impact: %s ==\n' "$sym"
    gitnexus impact "$sym" 2>/dev/null || printf '(impact failed)\n'
  fi
else
  printf '\n(not in a git repo — skipping per-repo checks)\n'
fi
