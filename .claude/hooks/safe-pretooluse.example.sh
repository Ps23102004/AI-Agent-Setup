#!/usr/bin/env bash
# safe-pretooluse.example.sh — INERT EXAMPLE. NOT REGISTERED. NOT EXECUTABLE.
#
# Template for a Claude Code PreToolUse hook. It is intentionally harmless: it
# reads the hook event, prints a one-line summary to stderr, and exits 0
# (allow). It performs NO mutation — no eval, no command execution, no network,
# no file writes, no secret access.
#
# Phase 2A ships this as documentation only. It is NOT wired into any
# settings.json and is NOT marked executable, so Claude Code will not run it.
#
# A PreToolUse hook receives a JSON event on stdin and signals via exit code:
#   exit 0   -> allow the tool call
#   exit !=0 -> block the tool call
set -euo pipefail

# Read the hook event (JSON) from stdin WITHOUT interpreting or executing it.
event="$(cat || true)"

# Observe only: print a short, non-sensitive summary to stderr.
# Report the byte length only — never echo the payload, which may contain
# sensitive tool input.
echo "[pretooluse:example] received hook event (${#event} bytes) — inert template, allowing" >&2

# Allow the tool call. A real hook could exit non-zero here to block.
exit 0
