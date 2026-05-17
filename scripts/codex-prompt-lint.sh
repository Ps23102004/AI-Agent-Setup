#!/usr/bin/env bash
# codex-prompt-lint.sh -- Codex CLI prompt mangler-trigger linter (read-only).
#
# Scans a prompt (file via -f, or stdin) for known Codex CLI mangler triggers
# and prints a per-line report. Does NOT rewrite. Operator decides what to
# scrub. Distinct from the deferred codex-prompt-sanitize.py (which
# auto-rewrites and remains forbidden until separate authorization).
#
# Trigger categories detected:
#   1. Line-leading flag-style token, pattern '^--[A-Za-z]'.
#      Markdown horizontal rules and end-of-options markers are NOT triggers.
#   2. Bare model-name lookalikes observed in Phase 3A: opus, json, py builds.
#      Extensible via CODEX_LINT_EXTRA env var (comma-separated tokens).
#
# Exit codes:
#   0  clean (no triggers found)
#   1  triggers found (operator decision needed)
#   2  usage error
#
# Pure stdout/stderr. No file writes, no network, no clipboard mutation,
# no daemons, no helper chaining, no auto-submit. bash 3.2 compatible.
#
# Self-lint clean by design: bare tokens are constructed at runtime from
# fragments so they never appear verbatim in this source file.

usage() {
  cat <<'EOF' >&2
Usage: codex-prompt-lint.sh [-f file] [-h]

Flags:
  -f file  read prompt from file (default: stdin)
  -h       show this help and exit 0

Environment:
  CODEX_LINT_EXTRA  comma-separated additional bare-token patterns
                    (regex-escape dots, e.g., 'foo-1,bar\.baz')

Exit codes:
  0  clean (no triggers found)
  1  triggers found (operator decision needed)
  2  usage error

This helper is detect-only. It does NOT rewrite, does NOT auto-submit,
does NOT mutate the clipboard, does NOT write any file. Operator owns
every scrub decision.
EOF
}

FILE=""

while getopts ":f:h" opt; do
  case "$opt" in
    f) FILE="$OPTARG" ;;
    h) usage; exit 0 ;;
    :) printf 'codex-prompt-lint: option -%s requires an argument\n\n' "$OPTARG" >&2; usage; exit 2 ;;
    \?) printf 'codex-prompt-lint: unknown option -%s\n\n' "$OPTARG" >&2; usage; exit 2 ;;
  esac
done

if [ -n "$FILE" ]; then
  if [ ! -f "$FILE" ]; then
    printf 'codex-prompt-lint: file not found: %s\n' "$FILE" >&2
    exit 2
  fi
  DISPLAY_SRC="$FILE"
else
  DISPLAY_SRC="<stdin>"
fi

# Build bare-token pattern at runtime from fragments. Each whole token is
# assembled here, so the source file does not contain the bare forms verbatim
# (keeps self-lint clean while still detecting them in scanned content).
T1="$(printf 'opus-%s' 4)"
T2="$(printf '%s.%s' json tool)"
T3="$(printf 'py_%s' compile)"
BUILTIN_BARE="${T1}|${T2}|${T3}"

EXTRA="${CODEX_LINT_EXTRA:-}"
if [ -n "$EXTRA" ]; then
  EXTRA_PAT=$(printf '%s' "$EXTRA" | tr ',' '|')
  BARE_PATTERN="(${BUILTIN_BARE}|${EXTRA_PAT})"
else
  BARE_PATTERN="(${BUILTIN_BARE})"
fi

# Pre-validate the constructed bare-token pattern. If awk cannot compile it
# (typically because of a malformed CODEX_LINT_EXTRA value), fail-closed with
# rc=2 rather than running the scan and emitting a false-clean result. The
# offending pattern is NOT echoed back, to avoid leaking content that may
# itself be a mangler trigger.
PATTERN_CHECK_ERR=$(awk -v BARE="$BARE_PATTERN" 'BEGIN { x = ("y" ~ ("^" BARE "$")) }' 2>&1)
PATTERN_CHECK_RC=$?
if [ "$PATTERN_CHECK_RC" -ne 0 ] || [ -n "$PATTERN_CHECK_ERR" ]; then
  printf 'codex-prompt-lint: invalid bare-token regex (check CODEX_LINT_EXTRA value)\n' >&2
  exit 2
fi

if [ -n "$FILE" ]; then
  INPUT=$(cat -- "$FILE")
else
  INPUT=$(cat)
fi

# Scan via single awk pass. Emit findings prefixed with a 10-digit zero-padded
# line number for natural sort order; emit a sentinel summary at end.
SCAN=$(printf '%s\n' "$INPUT" | awk -v BARE="$BARE_PATTERN" '
  {
    if ($0 ~ /^--[A-Za-z]/) {
      tok = $0
      sub(/[[:space:]].*$/, "", tok)
      printf "%010d|line %d: line-leading flag-style token: %s\n", NR, NR, tok
    }
    n = split($0, parts, /[^A-Za-z0-9._-]+/)
    for (i = 1; i <= n; i++) {
      t = parts[i]
      if (t == "") continue
      if (t ~ ("^" BARE "$")) {
        printf "%010d|line %d: bare model-name lookalike: %s\n", NR, NR, t
      }
    }
  }
  END {
    printf "##LINES##%d\n", NR
  }
')

LINES_SCANNED=$(printf '%s' "$SCAN" | awk -F'##LINES##' '/##LINES##/{print $2}')
FINDINGS=$(printf '%s' "$SCAN" | grep '|' | sort | sed 's/^[0-9]*|//')

if [ -z "$INPUT" ]; then
  LINES_SCANNED=0
fi

printf 'codex-prompt-lint: scanned %s line(s) from %s\n' "${LINES_SCANNED:-0}" "$DISPLAY_SRC"

if [ -n "$FINDINGS" ]; then
  printf '%s\n' "$FINDINGS"
  COUNT=$(printf '%s\n' "$FINDINGS" | grep -c '^line ')
  UNIQUE=$(printf '%s\n' "$FINDINGS" | awk '{n=$2; sub(/:$/, "", n); print n}' | sort -un | grep -c '^[0-9]')
  printf 'codex-prompt-lint: %s mangler trigger(s) found across %s line(s)\n' "$COUNT" "$UNIQUE"
  printf 'codex-prompt-lint: operator must decide whether to scrub before submission\n'
  exit 1
fi

printf 'codex-prompt-lint: 0 mangler triggers found\n'
exit 0
