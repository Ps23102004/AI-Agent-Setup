#!/usr/bin/env bash
# gitnexus-impact.sh -- consistent-surface wrapper for `gitnexus impact <symbol>`.
#
# Read-only pass-through. Adds:
#   - clean failure messaging when gitnexus is unavailable or the current
#     repo is not indexed
#   - repo-id assistance (lists available indexed repos when the current
#     directory cannot be used)
#   - HALT-IF-HIGH reminder always printed as footer
#
# Does NOT mutate the gitnexus index, the repo, or any other helper. Does NOT
# call APIs, mutate the clipboard, run in the background, or chain to other
# scripts in ~/AI-Agent-Setup/scripts/.
#
# Exit codes:
#   0  gitnexus impact ran successfully (regardless of HIGH/MEDIUM/LOW level;
#      operator reads the output and decides)
#   1  gitnexus impact returned non-zero
#   2  usage error / gitnexus not on PATH / current repo not indexed

set -u

usage() {
  cat <<'EOF' >&2
Usage: gitnexus-impact.sh [-h] <symbol>

Wraps `gitnexus impact <symbol>` with a consistent surface, clean failure
messaging, and a HALT-IF-HIGH reminder footer. Must be invoked from inside
an indexed repo (this matches the gitnexus-preflight.sh discipline).

Flags:
  -h   show this help and exit 0

Exit codes:
  0  gitnexus impact succeeded
  1  gitnexus impact failed
  2  usage error / gitnexus unavailable / current repo not indexed

This helper is read-only. It does NOT mutate the index, NOT call APIs,
NOT mutate the clipboard, NOT chain to other helpers, NOT run in the
background. The HALT-IF-HIGH decision belongs to the operator.
EOF
}

# Parse flags (getopts only handles -h; positional symbol comes after).
while getopts ":h" opt; do
  case "$opt" in
    h) usage; exit 0 ;;
    \?) printf 'gitnexus-impact: unknown option -%s\n\n' "$OPTARG" >&2; usage; exit 2 ;;
  esac
done
shift $((OPTIND - 1))

if [ $# -lt 1 ]; then
  printf 'gitnexus-impact: missing required <symbol> argument\n\n' >&2
  usage
  exit 2
fi
if [ $# -gt 1 ]; then
  printf 'gitnexus-impact: too many arguments (expected one <symbol>; got %d)\n\n' "$#" >&2
  usage
  exit 2
fi

SYMBOL="$1"

if ! command -v gitnexus >/dev/null 2>&1; then
  cat >&2 <<'EOF'
gitnexus-impact: GitNexus is not on PATH. Stop and ask the operator unless
this work is a docs-only / metadata-only low-risk path per Operational Rules
section 2.
EOF
  exit 2
fi

# Helper: emit the indexed-repo list to stderr as a hint.
emit_repo_list_hint() {
  printf '\n--- available indexed repos (gitnexus list) ---\n' >&2
  gitnexus list >&2 || printf '(no repos indexed)\n' >&2
}

# Must be inside a git repo.
if ! git -C . rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  printf 'gitnexus-impact: not inside a git repo; cd into an indexed repo first, or pick one from the list below.\n' >&2
  emit_repo_list_hint
  exit 2
fi

# Current repo must be indexed (probe via gitnexus status).
if ! gitnexus status >/dev/null 2>&1; then
  printf 'gitnexus-impact: current repo is not indexed; gitnexus status failed.\n' >&2
  emit_repo_list_hint
  exit 2
fi

REPO_PATH="$(git -C . rev-parse --show-toplevel 2>/dev/null)"

printf '== gitnexus-impact ==\n'
printf 'symbol: %s\n' "$SYMBOL"
printf 'repo:   %s\n' "${REPO_PATH:-<unknown>}"
printf '\n--- impact analysis ---\n'

gitnexus impact "$SYMBOL"
IMPACT_RC=$?

printf '\n--- reminder ---\n'
printf 'HIGH-impact changes require explicit operator confirmation before edit.\n'
printf 'See ~/AI-Brain/Obsidian-Vault/AI Setup/Operational Rules.md (section 2).\n'

exit "$IMPACT_RC"
