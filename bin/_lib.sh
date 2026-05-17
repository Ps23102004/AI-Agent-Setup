#!/usr/bin/env bash
# _lib.sh — shared helpers for AI-Agent-Setup/bin wrappers.
# Source this; do not execute directly. Bash 3.2 compatible (macOS default).

# Resolve key paths (override via env if your layout differs).
AIOS_ROOT="${AIOS_ROOT:-$HOME/AI-Agent-Setup}"
AIOS_VAULT="${AIOS_VAULT:-$HOME/AI-Brain/Obsidian-Vault}"
AIOS_BIN="$AIOS_ROOT/bin"

# Colors only when writing to a terminal.
if [ -t 1 ]; then
  C_RESET=$'\033[0m'; C_RED=$'\033[31m'; C_GRN=$'\033[32m'
  C_YEL=$'\033[33m'; C_BLU=$'\033[34m'; C_DIM=$'\033[2m'; C_BLD=$'\033[1m'
else
  C_RESET=''; C_RED=''; C_GRN=''; C_YEL=''; C_BLU=''; C_DIM=''; C_BLD=''
fi

section() { printf '\n%s== %s ==%s\n' "$C_BLD" "$1" "$C_RESET"; }
ok()      { printf '  %sPASS%s  %s\n' "$C_GRN" "$C_RESET" "$1"; }
warn()    { printf '  %sWARN%s  %s\n' "$C_YEL" "$C_RESET" "$1"; }
fail()    { printf '  %sFAIL%s  %s\n' "$C_RED" "$C_RESET" "$1"; }
info()    { printf '  %s%s%s\n' "$C_DIM" "$1" "$C_RESET"; }
note()    { printf '%s%s%s\n'   "$C_DIM" "$1" "$C_RESET"; }
heading() { printf '\n%s%s%s\n' "$C_BLD$C_BLU" "$1" "$C_RESET"; }

have()    { command -v "$1" >/dev/null 2>&1; }

# http_code URL [timeout] -> prints exactly one HTTP status code (000 on failure)
http_code() {
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time "${2:-3}" "$1" 2>/dev/null)
  printf '%s' "${code:-000}"
}
