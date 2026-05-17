---
type: template
template-for: codex-review-packet
created: 2026-05-11
tags: [ai-setup, template, codex-gate, review-packet]
---

# Codex Review Packet — Template

Reusable structure for any Codex planner or reviewer gate call. Operator-invoked. Scrub bare model-name lookalikes and line-leading `--flag` tokens before sending — the Codex CLI may misread them as model selectors (observed 2026-05-11: `json.tool`, `opus-4`, `py_compile`).

Canonical location: `~/AI-Agent-Setup/templates/codex-review-packet.md`. Vault pointer: `AI Setup/Templates/Codex Review Packet.md`.

## When to use

- After a Phase 3A helper is written but not yet installed (planner gate).
- After install when the diff is final (reviewer gate).
- Any `/ai-workflow` step that requires a Codex verdict per [[Operational Rules]].

## Packet structure

Copy below the divider and fill in.

---

### 1. Task summary
One sentence — what is being changed and why.

### 2. Classification
- Type: `repo` / `research` / `content` / `university` / `gamedev` / `helix` / `personal`
- Gate role: `planner` (pre-edit) / `reviewer` (post-edit)

### 3. Files touched
Absolute or vault-relative paths. Indicate new vs modified vs deleted.

### 4. Diff summary
- For new files: 1–3 sentence description of behavior.
- For modified files: changed regions only.
- Skip unchanged context — link to the file path so Codex can read it directly.

### 5. Validation results
- Compile / syntax check: command + result.
- Behavioral tests: list each test + pass/fail.
- Manual dry run: where, what was observed.

### 6. GitNexus result (if applicable)
- Repo id.
- Pre-flight: `gitnexus status` summary.
- Impact: `gitnexus impact <symbol>` — HIGH / MEDIUM / LOW / none.
- Skip rule invoked (if any): see [[Operational Rules]] section 2.

### 7. Risks
- Known risks of the change.
- Reversibility (single file? one alias? mass rewrite?).
- Out-of-scope items the change explicitly does NOT do.

### 8. Reviewer question
The exact question for Codex. Be concrete. Avoid bare model-name tokens (do not write `opus-4` or `py_compile` standalone) and avoid line-leading `--flag` tokens — Codex CLI may misread them as model selectors.

### 9. Expected verdict format
Codex returns one of:
- `approve`
- `request-changes`
- `block`
- `cannot determine` (only if Codex CLI is unreachable or mangles the prompt)

Plus verbatim text and five check lines:
- coverage check
- risk check
- scope check
- Helix check
- out-of-scope check

---

## Related
- Workflow: `~/AI-Agent-Setup/.claude/workflows/ai-workflow.md` (Step 5 planner, Step 7 reviewer)
- Decision template: [[Templates/Decision Record]] — destination for the verdict
- Rules: [[Operational Rules]]
- Sanitizer status: deferred (install-log 2026-05-11 entry)
