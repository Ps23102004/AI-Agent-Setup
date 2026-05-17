#!/usr/bin/env bash
# dr-draft.sh -- Decision Record drafter (read-only).
# Emits a Markdown Decision Record skeleton to stdout for the canonical
# AI Setup/04 - Installation Log entry format. Operator pipes the output to
# a temp file or pastes it into Obsidian after editing.
# Does NOT prepend to the Installation Log. Does NOT mutate the clipboard.
# No file writes, no API calls, no network, no daemons. bash 3.2 compatible.
# Exit 0 on success, 2 on usage error.

usage() {
  cat <<'EOF' >&2
Usage: dr-draft.sh [-t title] [-q question] [-d decision] [-f files] [-v validation] [-n next] [-h]

Flags (all optional; missing fields render as explicit placeholders):
  -t  title (heading text after the auto-prepended date)
  -q  question
  -d  decision
  -f  files touched (single bullet line; operator may semicolon-separate)
  -v  validation summary
  -n  next step
  -h  show this help and exit 0

Date is auto-prepended from `date '+%Y-%m-%d'`.
Output goes to stdout only. The helper does NOT prepend to the Installation Log.

Examples:
  dr-draft.sh                                                  # full-placeholder template
  dr-draft.sh -t 'Phase 4 task #2 -- example.sh shipped'       # title only
  dr-draft.sh -t '...' -q '...' -d '...' > /tmp/dr.md          # pipe for manual review
EOF
}

TITLE=""
QUESTION=""
DECISION=""
FILES=""
VALIDATION=""
NEXT=""

while getopts ":t:q:d:f:v:n:h" opt; do
  case "$opt" in
    t) TITLE="$OPTARG" ;;
    q) QUESTION="$OPTARG" ;;
    d) DECISION="$OPTARG" ;;
    f) FILES="$OPTARG" ;;
    v) VALIDATION="$OPTARG" ;;
    n) NEXT="$OPTARG" ;;
    h) usage; exit 0 ;;
    :) printf 'dr-draft: option -%s requires an argument\n\n' "$OPTARG" >&2; usage; exit 2 ;;
    \?) printf 'dr-draft: unknown option -%s\n\n' "$OPTARG" >&2; usage; exit 2 ;;
  esac
done

DATE="$(date '+%Y-%m-%d')"

[ -n "$TITLE" ]      || TITLE='[fill in title]'
[ -n "$QUESTION" ]   || QUESTION='[fill in question]'
[ -n "$DECISION" ]   || DECISION='[fill in decision]'
[ -n "$FILES" ]      || FILES='[fill in files touched]'
[ -n "$VALIDATION" ] || VALIDATION='[fill in validation results]'
[ -n "$NEXT" ]       || NEXT='[fill in next step]'

printf '### %s — %s\n' "$DATE" "$TITLE"
printf -- '- **Question:** %s\n' "$QUESTION"
printf -- '- **Options considered:**\n'
printf '  1. [option 1]\n'
printf '  2. [option 2]\n'
printf '  3. [option 3]\n'
printf -- '- **Decision:** %s\n' "$DECISION"
printf -- '- **Dissents:** [none recorded / fill in]\n'
printf -- '- **Reason:** [fill in reason; for gated work, include planner verdict verbatim and validation metrics]\n'
printf -- '- **Validation:** %s\n' "$VALIDATION"
printf -- '- **Codex verdict:** [planner / reviewer verdicts when gated]\n'
printf -- '- **Next step:** %s\n' "$NEXT"
printf -- '- **Files touched:**\n'
printf '  - %s\n' "$FILES"
printf -- '- **Out of scope (binding):**\n'
printf '  - [list bindings respected; e.g., no shell-rc edits, no Helix touches, no API additions]\n'

exit 0
