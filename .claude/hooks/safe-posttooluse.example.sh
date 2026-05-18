#!/usr/bin/env bash
# safe-posttooluse.example.sh — INERT EXAMPLE. NOT REGISTERED. NOT EXECUTABLE.
#
# Template for a Claude Code PostToolUse hook. It reads the hook event, prints
# a one-line summary to stderr, and exits 0. It performs NO mutation — no eval,
# no command execution, no network, no file writes, no secret access.
#
# Phase 2A ships this as documentation only. It is NOT wired into any
# settings.json and is NOT marked executable.
#
# A PostToolUse hook runs AFTER a tool call completes and observes the result.
set -euo pipefail

# Read the hook event (JSON) from stdin WITHOUT interpreting or executing it.
event="$(cat || true)"

# Observe only: print a short, non-sensitive summary to stderr (byte length
# only — never echo the payload).
echo "[posttooluse:example] observed hook event (${#event} bytes) — inert template" >&2

exit 0
