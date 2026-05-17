#!/usr/bin/env bash
# workstate.sh — print operator state summary (read-only).
#
# Reports cwd, git state (if in a repo), Obsidian vault presence,
# GitNexus CLI presence, and which AI-Agent-Setup scripts are installed.
#
# No mutation. No installs. No shell-rc edits. Exit 0.

set -u

VAULT="$HOME/AI-Brain/Obsidian-Vault"
SCRIPTS="$HOME/AI-Agent-Setup/scripts"

printf '== workstate (%s) ==\n' "$(date '+%Y-%m-%d %H:%M:%S')"
printf 'cwd:       %s\n' "$(pwd)"

if git -C . rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null)
  porcelain=$(git status --porcelain 2>/dev/null)
  dirty=$(printf '%s\n' "$porcelain" | awk 'NF && $0 !~ /^\?\?/{c++} END{print c+0}')
  untracked=$(printf '%s\n' "$porcelain" | awk '$0 ~ /^\?\?/{c++} END{print c+0}')
  printf 'git:       repo (branch=%s, dirty=%s, untracked=%s)\n' "$branch" "$dirty" "$untracked"
else
  printf 'git:       not in a git repo\n'
fi

if [ -d "$VAULT" ]; then
  printf 'vault:     present (%s)\n' "$VAULT"
else
  printf 'vault:     MISSING (%s)\n' "$VAULT"
fi

if command -v gitnexus >/dev/null 2>&1; then
  ver=$(gitnexus --version 2>/dev/null | head -n1)
  printf 'gitnexus:  available (%s)\n' "${ver:-unknown}"
else
  printf 'gitnexus:  not on PATH\n'
fi

printf 'scripts:\n'
for f in vault-xlink-audit.py workstate.sh gitnexus-preflight.sh last-3-entries.sh phase-state.sh open-phase-notes.sh aios-summary.sh gitnexus-stale.sh mode-b-dispatch.sh mode-b-prompts.sh dr-draft.sh codex-prompt-lint.sh gitnexus-impact.sh codex-gate.sh codex-prompt-sanitize.py; do
  if [ -f "$SCRIPTS/$f" ]; then
    printf '  [x] %s\n' "$f"
  else
    printf '  [ ] %s (not installed)\n' "$f"
  fi
done
