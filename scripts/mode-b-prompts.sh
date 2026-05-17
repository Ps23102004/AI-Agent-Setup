#!/usr/bin/env bash
# mode-b-prompts.sh -- Mode B council-dispatch prompt drafter (read-only).
# Emits per-provider prompt drafts in clipboard-copy-friendly blocks for one of
# the 7 task types, covering the pre-execution phase of the council loop.
# Codex REVIEWER prompts are post-execution and use Templates/Codex Review
# Packet directly (operator hand-fills diff + metrics) -- not emitted here.
# No execution, no API calls, no automation, no browser, no filesystem writes,
# no clipboard mutation. bash 3.2 compatible. Exit 0 on success, 2 on usage error.

usage() {
  cat <<'EOF' >&2
Usage: mode-b-prompts.sh <task-type> [task-summary]

Task types (same vocabulary as mode-b-dispatch.sh):
  repo        - non-trivial code change
  research    - external docs / web / video synthesis
  content     - user-facing prose / scripts / posts
  university  - coursework / study notes
  gamedev     - game-development task
  helix       - Helix workspace work
  personal    - personal automation / one-off shell

Output: one stdout block per provider in the pre-execution routing for the
given task type. Each block is delimited by '=== <PROVIDER> ==='. Codex
reviewer prompts are NOT emitted here -- they need the diff and use the
canonical Templates/Codex Review Packet structure.

Examples:
  mode-b-prompts.sh repo "Add gitnexus-stale helper"
  mode-b-prompts.sh helix "Refine xsimd metadata"

This helper is read-only: pure stdout, no clipboard mutation, no API calls,
no browser, no filesystem writes. Pair with mode-b-dispatch.sh for the
routing checklist and stop conditions.
EOF
}

if [ -z "${1:-}" ]; then
  usage
  exit 2
fi

TYPE="$1"
SUMMARY="${2:-[fill in one-line summary]}"

emit_header() {
  printf '\n=== %s ===\n' "$1"
}

emit_chatgpt_brief() {
  emit_header "ChatGPT (brief / prompter)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Prompter / Synthesizer / Workflow Writer.\n'
  printf 'Produce a clean, copyable task brief I can hand to the rest of the council:\n'
  printf '  1. One-sentence intent.\n'
  printf '  2. Inputs (data, files, repos, context).\n'
  printf '  3. Outputs (deliverables, files touched, tests).\n'
  printf '  4. Constraints (Helix isolation, no API keys, frozen surfaces, gitnexus-first).\n'
  printf '  5. Acceptance criteria (what "done" looks like).\n'
  printf 'Keep it tight. No prose padding.\n'
}

emit_chatgpt_synth() {
  emit_header "ChatGPT (synthesizer)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Synthesize across the research sources the council just produced.\n'
  printf 'Inputs to paste below this line: [Gemini findings] [Grok critique if any] [primary docs].\n'
  printf 'Output:\n'
  printf '  1. Consolidated answer (cited).\n'
  printf '  2. Open questions.\n'
  printf '  3. Recommended next action for Claude to log.\n'
}

emit_chatgpt_draft() {
  emit_header "ChatGPT (drafter)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Prompter / Synthesizer / Workflow Writer.\n'
  printf 'Produce a first-draft of the user-facing content described above.\n'
  printf 'Include: hook, body, close, target-audience note, voice/tone check.\n'
}

emit_chatgpt_restructure() {
  emit_header "ChatGPT (study restructurer)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Prompter / Synthesizer.\n'
  printf 'Inputs to paste below this line: [Gemini primary-source synthesis].\n'
  printf 'Output: restructure for study:\n'
  printf '  1. Core concepts (bulleted).\n'
  printf '  2. Worked examples.\n'
  printf '  3. Practice drills.\n'
  printf '  4. One-line summary for the Obsidian note.\n'
}

emit_chatgpt_personal() {
  emit_header "ChatGPT (intent-cleaner)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Prompter.\n'
  printf 'Restate the operator intent as a single-sentence action plus explicit constraints.\n'
  printf 'Flag anything destructive, irreversible, or that touches shared accounts.\n'
}

emit_codex_planner() {
  emit_header "Codex (planner -- binding)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Planner / Manager / Reviewer (binding verdict).\n'
  printf 'Produce a plan using the canonical Codex Review Packet shape:\n'
  printf '  1. Three viable approaches (with trade-offs).\n'
  printf '  2. Recommendation (one of the three) + reason.\n'
  printf '  3. Files to be touched (exact paths).\n'
  printf '  4. Tests / validation per file.\n'
  printf '  5. Risk checklist (Helix isolation, gitnexus impact, frozen-surface drift).\n'
  printf '  6. Stop conditions specific to this task.\n'
  printf 'Verdict line at the end: APPROVE | REQUEST_CHANGES | BLOCK.\n\n'
  printf 'Packet template reference: ~/AI-Agent-Setup/templates/codex-review-packet.md\n'
  printf 'CLI scrub reminder: before sending, remove bare model-name lookalikes and any\n'
  printf 'line-leading flag-style tokens from this prompt (Phase 3B mangling triggers).\n'
}

emit_codex_helix_planner() {
  emit_header "Codex (Helix-compliance planner -- binding)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Planner with Helix-workflow-compliance authority.\n'
  printf 'Produce a Helix-binding plan:\n'
  printf '  1. Target workspace ([sol] / [f2p] / [meta]) -- exactly one.\n'
  printf '  2. Files inside that workspace to be touched (exact paths).\n'
  printf '  3. Cross-workspace touch check (must be NONE).\n'
  printf '  4. Workspace CLAUDE.md acknowledgement (read before edit -- yes/no).\n'
  printf '  5. gitnexus impact analysis (HIGH/MEDIUM/LOW + reason).\n'
  printf '  6. Tests / validation per file.\n'
  printf '  7. Stop conditions.\n'
  printf 'Verdict line at the end: APPROVE | REQUEST_CHANGES | BLOCK.\n\n'
  printf 'Packet template reference: ~/AI-Agent-Setup/templates/codex-review-packet.md\n'
  printf 'CLI scrub reminder: remove bare model-name lookalikes and any line-leading\n'
  printf 'flag-style tokens before sending (Phase 3B mangling triggers).\n'
}

emit_codex_gamedev_planner() {
  emit_header "Codex (gamedev planner -- binding)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Planner / Manager / Reviewer with engine-aware scope.\n'
  printf 'Produce a plan:\n'
  printf '  1. Engine context (Unity / Unreal / Godot / custom -- state explicitly).\n'
  printf '  2. Three viable approaches (with trade-offs).\n'
  printf '  3. Recommendation + reason.\n'
  printf '  4. Files / assets to be touched (exact paths inside game project).\n'
  printf '  5. Cross-project import check (must be NONE).\n'
  printf '  6. gitnexus impact (HIGH/MEDIUM/LOW).\n'
  printf '  7. Tests / playtest validation.\n'
  printf '  8. Stop conditions.\n'
  printf 'Verdict line at the end: APPROVE | REQUEST_CHANGES | BLOCK.\n\n'
  printf 'Packet template reference: ~/AI-Agent-Setup/templates/codex-review-packet.md\n'
  printf 'CLI scrub reminder: remove bare model-name lookalikes and any line-leading\n'
  printf 'flag-style tokens before sending (Phase 3B mangling triggers).\n'
}

emit_gemini_research() {
  emit_header "Gemini (researcher)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Researcher + Coding Researcher.\n'
  printf 'Find primary sources, current docs, and prior art relevant to the task.\n'
  printf 'Prefer official docs and recent (within 12 months) publications.\n'
  printf 'Output:\n'
  printf '  1. Findings grouped by source (with URLs).\n'
  printf '  2. Cited quotes (verbatim) where claims are non-obvious.\n'
  printf '  3. Open questions the research did not resolve.\n'
  printf 'Source-of-truth ambiguity: cite primary docs only.\n'
}

emit_gemini_engine() {
  emit_header "Gemini (engine / library researcher)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Researcher.\n'
  printf 'Find engine docs, asset references, and library APIs relevant to this task.\n'
  printf 'Output:\n'
  printf '  1. Relevant API / asset references (with URLs).\n'
  printf '  2. Working code examples (verbatim, cited).\n'
  printf '  3. Pitfalls / known issues for this engine version.\n'
}

emit_gemini_primary() {
  emit_header "Gemini (primary-source synthesizer)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Researcher.\n'
  printf 'Synthesize the primary source (lecture / paper / chapter) into:\n'
  printf '  1. Source citation (title, author, where to find it).\n'
  printf '  2. Core claims (with quoted attributions).\n'
  printf '  3. Definitions of key terms.\n'
  printf '  4. Worked examples from the source.\n'
}

emit_grok_critique() {
  emit_header "Grok (critic -- optional)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Critic / adversarial reviewer.\n'
  printf 'Attack the plan/draft above aggressively:\n'
  printf '  1. Weakest assumption.\n'
  printf '  2. Edge cases not covered.\n'
  printf '  3. Failure modes under load / scale / hostile input.\n'
  printf '  4. Reversibility audit (what cannot be undone).\n'
  printf 'Optional for routine internal tasks. Recommended for irreversible / public-facing work.\n'
}

emit_grok_audience() {
  emit_header "Grok (audience / social critic)"
  printf 'Task type: %s\n' "$TYPE"
  printf 'Task summary: %s\n\n' "$SUMMARY"
  printf 'Role: Critic + social/X/Instagram researcher.\n'
  printf 'Review the draft above for audience reception:\n'
  printf '  1. Likely audience reactions (positive / negative).\n'
  printf '  2. Brand / voice drift (vs prior posts -- name any references used).\n'
  printf '  3. Sensitive claims that need primary-source backing.\n'
  printf '  4. Edge-case readings (worst plausible interpretation).\n'
}

case "$TYPE" in
  repo|research|content|university|gamedev|helix|personal) ;;
  *)
    printf 'mode-b-prompts: unknown task type %s\n\n' "$TYPE" >&2
    usage
    exit 2
    ;;
esac

printf '== mode-b-prompts (%s) ==\n' "$(date '+%Y-%m-%d %H:%M:%S')"
printf 'Council Prompt Drafts -- Mode B v1 -- type: %s\n' "$TYPE"
printf 'Task: %s\n' "$SUMMARY"
printf '==========================================\n'

case "$TYPE" in
  repo)
    emit_chatgpt_brief
    emit_codex_planner
    emit_gemini_research
    emit_grok_critique
    ;;
  research)
    emit_chatgpt_brief
    emit_gemini_research
    emit_grok_critique
    emit_chatgpt_synth
    ;;
  content)
    emit_chatgpt_draft
    emit_gemini_research
    emit_grok_audience
    ;;
  university)
    emit_gemini_primary
    emit_chatgpt_restructure
    ;;
  gamedev)
    emit_codex_gamedev_planner
    emit_gemini_engine
    ;;
  helix)
    emit_codex_helix_planner
    ;;
  personal)
    emit_chatgpt_personal
    ;;
esac

printf '\n=== NOTES ===\n'
printf 'Pre-execution prompts only. Codex REVIEWER prompts (post-execution) use\n'
printf '~/AI-Agent-Setup/templates/codex-review-packet.md directly -- they need the diff.\n'
printf 'Operator copies each block above into the respective provider UI.\n'
printf 'No clipboard mutation, no API calls, no automation in this helper.\n'
printf 'Pair with: bash ~/AI-Agent-Setup/scripts/mode-b-dispatch.sh %s "%s"\n' "$TYPE" "$SUMMARY"
printf 'for the routing checklist and stop conditions.\n'

exit 0
