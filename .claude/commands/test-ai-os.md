---
description: Run the AI-OS validation suite and interpret the results
argument-hint: [optional: --quick]
---

Run the **AI Operating System validation suite**.

## Steps
1. Run `ai-test $ARGUMENTS` (use `--quick` to skip the slow model-generation and
   MCP health checks).
2. Read the PASS / WARN / FAIL output.
3. Report to the user:
   - the headline (passed / failed, with the counts)
   - every **FAIL** line, with the concrete fix command shown by the suite
   - notable **WARN** lines worth attention
4. For each FAIL, say whether it is safely auto-fixable or needs a decision.
   Do **not** apply fixes automatically — propose them and let the user choose.

The suite exits non-zero if anything FAILs. The same checks back the validation
checklist in the final AI-OS report.
