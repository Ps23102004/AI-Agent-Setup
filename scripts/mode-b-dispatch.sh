#!/usr/bin/env bash
# mode-b-dispatch.sh -- Mode B council-dispatch ergonomics helper (read-only).
# Emits a populated dispatch checklist for one of 7 task types in the canonical
# council-routing output format. Operator works through the checklist manually.
# No execution, no API calls, no automation, no browser, no filesystem writes.
# bash 3.2 compatible. Exit 0 on success, exit 2 on usage error.

usage() {
  cat <<'EOF' >&2
Usage: mode-b-dispatch.sh <task-type> [task-summary]

Task types:
  repo        - non-trivial code change (planning + execution + review)
  research    - external docs / web / video synthesis
  content     - user-facing prose / scripts / posts
  university  - coursework / study notes
  gamedev     - game-development task (Codex-first planning)
  helix       - Helix workspace work (isolated, Codex-binding)
  personal    - personal automation / one-off shell

Examples:
  mode-b-dispatch.sh repo "Add gitnexus-stale helper"
  mode-b-dispatch.sh helix "Refine xsimd metadata"
EOF
}

if [ -z "${1:-}" ]; then
  usage
  exit 2
fi

TYPE="$1"
SUMMARY="${2:-[fill in]}"

case "$TYPE" in
  repo)
    ROUTING='  [ ] 1. ChatGPT      - clean task brief / prompt (Type, inputs, outputs, constraints)
  [ ] 2. Codex        - plan + risk checklist (3 approaches, recommendation, files, tests)
  [ ] 3. (Gemini)     - external research, prior art (optional)
  [ ] 4. (Grok)       - adversarial critique, edge cases (optional, recommended for irreversible)
  [ ] 5. Claude Code  - pre-flight (git status, gitnexus impact), execute smallest viable change, run tests
  [ ] 6. Codex review - approve / block / request changes on final diff
  [ ] 7. Claude log   - append Decision Record to AI Setup/04 - Installation Log.md'
    SKIP='  Gemini / Grok optional - skip when the task is fully internal and routine.'
    STOPS='  - HIGH / CRITICAL gitnexus impact warning -> halt and surface to operator
  - gitnexus unavailable on target repo -> stop and ask before any non-trivial edit
  - Helix cross-workspace touch suspected -> halt and surface
  - Codex CLI prompt mangling observed -> halt and surface (no override)
  - Material Claude vs Codex disagreement -> escalate to full council loop'
    ;;
  research)
    ROUTING='  [ ] 1. ChatGPT       - clean research brief (question, scope, sources)
  [ ] 2. Gemini        - external research (docs, web, video, large-context material)
  [ ] 3. (Grok)        - adversarial critique on findings (optional)
  [ ] 4. ChatGPT synth - synthesize across sources
  [ ] 5. Claude log    - append synthesis + Decision Record to Obsidian
  [ ] 6. Codex review  - approve / block on the recorded outcome'
    SKIP='  Grok optional - include when the topic is contested or has audience implications.'
    STOPS='  - Source-of-truth ambiguity -> require Gemini to cite primary docs
  - Synthesis lacks citations -> halt and re-route to ChatGPT synth step'
    ;;
  content)
    ROUTING='  [ ] 1. ChatGPT      - brief + draft (user-facing prose / script / post)
  [ ] 2. Gemini       - research support, examples
  [ ] 3. Grok         - critique, edge cases, audience reactions
  [ ] 4. Claude store - write final to Obsidian / target file
  [ ] 5. Codex review - approve / block on the final stored output'
    SKIP='  (no skips for content type - all four producers usually contribute)'
    STOPS='  - Brand / voice drift detected -> halt and re-route to ChatGPT
  - Sensitive audience claims -> require Grok pass before publishing'
    ;;
  university)
    ROUTING='  [ ] 1. Gemini       - primary source / lecture / paper synthesis
  [ ] 2. ChatGPT      - restructure for study (concepts, examples, drills)
  [ ] 3. Claude store - write study note to Obsidian'
    SKIP='  Codex / Grok skipped - coursework rarely needs adversarial or safety review.'
    STOPS='  - Citation / attribution missing on quoted material -> halt and fix'
    ;;
  gamedev)
    ROUTING='  [ ] 1. Codex        - plan + risk (game-engine-aware, plus Helix-compliance check)
  [ ] 2. Gemini       - engine docs / asset / library research
  [ ] 3. Claude Code  - execute smallest viable change in the game project
  [ ] 4. Codex review - approve / block on final diff
  [ ] 5. Claude log   - append Decision Record to game-project journal'
    SKIP='  ChatGPT / Grok optional - include for design pitches, skip for routine fixes.'
    STOPS='  - Cross-project import suspected -> halt
  - HIGH / CRITICAL gitnexus impact -> halt'
    ;;
  helix)
    ROUTING='  [ ] 1. Codex              - Helix-compliance plan (workspace isolation, no cross-workspace imports)
  [ ] 2. Claude Code        - isolated execution inside the specified Helix workspace ONLY
  [ ] 3. Codex Helix review - approve / block specifically against Helix workflow rules
  [ ] 4. Claude log         - append Decision Record to Helix workspace journal AND AI Setup log'
    SKIP='  ChatGPT / Gemini / Grok skipped by default - Helix is a tight Codex-binding flow.'
    STOPS='  - Any cross-workspace touch ([sol]/[f2p]/[meta] mix) -> HALT and surface immediately
  - Workspace CLAUDE.md not read before edit -> halt and read
  - HIGH / CRITICAL gitnexus impact -> halt
  - Helix repo not invoked explicitly from inside its own context -> halt'
    ;;
  personal)
    ROUTING='  [ ] 1. ChatGPT    - clean intent into one-sentence action + constraints
  [ ] 2. Claude     - confirm intent with operator, then act on the smallest reversible scope
  [ ] 3. Claude log - append outcome to AI Setup/04 - Installation Log.md'
    SKIP='  Codex / Gemini / Grok skipped - personal automation is operator-direct.'
    STOPS='  - Action is destructive or irreversible -> halt and reconfirm
  - Action touches shared accounts / external services -> halt and reconfirm'
    ;;
  *)
    printf 'mode-b-dispatch: unknown task type %s\n\n' "$TYPE" >&2
    usage
    exit 2
    ;;
esac

printf '== mode-b-dispatch (%s) ==\n\n' "$(date '+%Y-%m-%d %H:%M:%S')"
printf 'Council Dispatch -- Mode B v1 -- type: %s\n' "$TYPE"
printf '==========================================\n\n'

printf 'Task: %s\n' "$SUMMARY"
printf 'Type: %s\n' "$TYPE"
printf 'Routing:\n%s\n\n' "$ROUTING"
printf 'Skip:\n%s\n\n' "$SKIP"
printf 'Stop conditions:\n%s\n\n' "$STOPS"

printf 'Reminders (standing, every loop):\n'
printf '  - Codex CLI: scrub bare model-name lookalikes and line-leading --flag tokens before sending.\n'
printf '  - Codex gates: use Templates/Codex Review Packet structure; reviewer = binding verdict.\n'
printf '  - Repo work: git status BEFORE and AFTER; gitnexus impact check before non-trivial edits.\n'
printf '  - Obsidian log: question, options, decision, dissents, reason, next step.\n'
printf '  - Halt-and-surface default: if anything mangles or surprises, stop and ask the operator.\n'

exit 0
