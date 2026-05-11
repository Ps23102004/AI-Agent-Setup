---
name: shared-council-routing
description: Invoke the Phase 5c shared council-room protocol. Routes a task across Codex (native CLI), ChatGPT (browser), Gemini (browser), Grok (browser), and Claude Code (native CLI, also moderator) using a shared transcript folder + cross-review + optional vote + binding Codex approval gate. No APIs, no OpenRouter, no paid keys. Default mode is manual paste; semi-auto via Playwright MCP if registered. Hierarchy is binding — Codex final reviewer, ChatGPT workflow/research manager, Gemini+Grok report through ChatGPT, Claude executes only after Codex approval.
---

# Skill: shared-council-routing

Mechanics for the `/shared-council-room` workflow. The workflow defines policy (when, why, what's logged). This skill defines mechanics (which file, which command, which fallback, what to print to the user).

If you're looking for the protocol itself, read [[12 - Shared Council Room Protocol]]. If you're looking for the per-agent connector definitions, read [[13 - Model Connector Registry]]. If you're looking for sequential routing instead, use `browser-session-routing.md`.

---

## Hierarchy (binding for every dispatch)

This skill **must** follow the council hierarchy when deciding who writes what, who reviews what, and what gets executed.

```
Tier 1 — Codex          (Chief Technical Manager / Final Reviewer)   [native Codex CLI]
Tier 2 — ChatGPT        (Workflow + Prompt + Research Manager)       [browser, Playwright MCP]
Tier 3 — Gemini, Grok   (Research / critique; report through Tier 2) [browser, Playwright MCP]
Tier 4 — Claude Code    (Operator / Executor; also moderator)        [native Claude Code CLI]
```

Authority flows down; reports flow up. Connector type per agent is canonical in [[13 - Model Connector Registry]] — read from there, do not duplicate here.

### Reporting chain (who hands what to whom)

- **Gemini → ChatGPT.** Gemini's turn-1 + turn-2 outputs feed ChatGPT's draft synthesis. Claude (moderator) physically routes the files, but the *logical* path is Gemini → ChatGPT.
- **Grok → ChatGPT.** Same for Grok.
- **ChatGPT → Codex.** ChatGPT's draft synthesis is the input to Codex's approval gate.
- **Codex → Parth (user).** Codex's verdict is the binding artifact the user reads.
- **Codex → Claude Code.** Once Codex's verdict is `approved`, Claude Code writes the execution plan section.

### When ChatGPT coordinates research (Tier 2 manager mode)

ChatGPT acts as the research-tier coordinator whenever any of these are true:

- Turn 1 needs sharper prompts for Gemini or Grok than the user's brief provides — ChatGPT writes those prompts and Claude dispatches them.
- A turn-2 cross-review surfaces a research follow-up that's not in scope of any single Tier-3 agent (e.g., "we need a quant check + a doc reference") — ChatGPT decides which Tier-3 agent gets the follow-up.
- The draft synthesis (step 9a) needs to reconcile Gemini and Grok findings — that's ChatGPT's job by default.

If ChatGPT is `unavailable`, Claude Code (moderator) plays the coordinator role inline and the synthesis records `chatgpt_unavailable: yes`.

### When Codex overrides ChatGPT coordination (Tier 1 override)

Codex may directly request research or critique from Gemini or Grok, bypassing ChatGPT. This is the **Codex override** path. It happens when:

- Codex's turn-1 plan needs a specific source-cited fact only Gemini can provide — Codex writes the request, Claude dispatches to Gemini directly.
- Codex's risk register requires an adversarial check only Grok can provide — Codex writes the request, Claude dispatches to Grok directly.
- Codex's approval gate is `changes-requested` and the redline names a specific Tier-3 follow-up — that follow-up is a Codex override.

Every override is recorded in the synthesis: `codex_override: yes` + the specific request. ChatGPT is informed (the override request goes into `shared_context.md` § Codex overrides) but does not gate it.

### When Claude Code may execute (Tier 4 operator gate)

Claude Code **may not execute** the action recommended by the council until **all** of these are true:

1. The Codex approval gate in `final-synthesis.md` is `approved` (verbatim).
2. The execution plan section (§ 3 of `final-synthesis.md`) has been populated with: exact next step, files that will change, reversal recipe, post-execution checklist.
3. The user has reviewed the synthesis. The workflow ends at "synthesis written"; the user triggers execution as a separate step.

If any of those are not true, Claude Code may still **moderate** (write `shared_context.md`, save responses to the run folder, run the cross-review quote-verify, etc.) — moderation is mechanical and does not require approval. But **actions outside the run folder** (code edits, shell commands, Obsidian writes, git operations) are gated on the three conditions above.

---

## When to invoke

Invoke automatically when:

- The user explicitly asks for council-room mode (e.g., "run a shared council", "send to all and cross-review", `/shared-council-room ...`).
- The task is high-stakes (irreversible, cross-repo, architecture-level, or destined for [[04 - Installation Log]]) AND no prior decision in Obsidian Memory MCP covers it.
- The user has indicated multi-agent peer-review is the goal, not just collecting independent positions.

Invoke **after asking once** when:

- The task is medium-stakes and the user might prefer sequential routing for speed. Council-room costs ~2N–3N agent turns plus paste-back.

Do **not** invoke for:

- Trivial single-file edits or formatting.
- Anything inside a Helix workspace (Helix has its own per-workspace setup).
- Anything the user wants done silently (council-room requires paste-back attention).
- Time-sensitive tasks (council-room is not fast).

---

## Prerequisites check

Run these before forming any packet. Halt on any failure.

1. **Memory lookup ready.** `mcp__obsidian-mind__search_memory` must be callable. Fall back to grep over `~/AI-Brain/Obsidian-Vault/AI Setup/` if the MCP isn't up.
2. **Helix scan clean.** Scan the task, brief, and context for `Helix`, `[sol]`, `[f2p]`, `[meta]`. Halt on any hit.
3. **Secret scan clean.** Regex for `sk-[A-Za-z0-9]{20,}`, `xai-[A-Za-z0-9]{20,}`, `AIza[A-Za-z0-9_-]{30,}`, AWS access-key patterns. Halt on any hit.
4. **API/key boundary.** Council-room runs use browser sessions only. If the user asked to route via API, hand off to `/ai-council-runtime`. If the user asked to route via OpenRouter, halt.
5. **Templates present.** Confirm these exist:
   - `~/AI-Agent-Setup/tools/ai-council/templates/council-brief.md`
   - `~/AI-Agent-Setup/tools/ai-council/templates/agent-response.md`
   - `~/AI-Agent-Setup/tools/ai-council/templates/cross-review.md`
   - `~/AI-Agent-Setup/tools/ai-council/templates/final-synthesis.md`
6. **Mode selection.**
   - **manual** if Playwright MCP is not registered OR any routed session lacks a profile dir OR any session-health check fails.
   - **semi-auto** if Playwright MCP is registered (look for `mcp__playwright__*` tools in the deferred list) AND every routed session has a profile dir under `~/AI-Agent-Setup/tools/browser-orchestration/profiles/<session>/` AND each session's home page shows an authenticated state.

State the chosen mode in **one line** before the first dispatch.

---

## Run-folder setup

```
RUN_ID="$(date +%Y%m%d-%H%M%S)--<slug>"
RUN_DIR="$HOME/AI-Agent-Setup/tools/ai-council/runs/$RUN_ID"
mkdir -p "$RUN_DIR/turn1" "$RUN_DIR/turn2" "$RUN_DIR/raw"
cp ~/AI-Agent-Setup/tools/ai-council/templates/council-brief.md "$RUN_DIR/council-brief.md"
```

Fill in `council-brief.md` (every `<…>` placeholder). Then write `shared_context.md` per [[12]] § Shared transcript format.

Naming rules:
- `<slug>` is 1–5 kebab-case words.
- Agent files are **lowercase**: `chatgpt.md`, `gemini.md`, `grok.md`, `codex.md`, `claude.md`.

---

## Turn 1 — dispatch (manual mode, default)

For each available agent, print this exact block. Use the same JSON envelope as `browser-session-routing.md` (`session`, `role`, `question`, `context`, `instructions`, `expected_output`) and **add** a `template_to_fill` field pointing to `agent-response.md`.

```
--- BEGIN SESSION: <Agent> ---
{
  "run_id": "<run-id>",
  "turn": 1,
  "session": "<Agent>",
  "role": "<from AI Setup/03 - Agent Roles>",
  "task": "<one-sentence task>",
  "brief_file": "runs/<run-id>/council-brief.md",
  "instructions": "<role-specific prompt verbatim from [[03 - Agent Roles]]>",
  "template_to_fill": "templates/agent-response.md",
  "expected_output": "Markdown matching agent-response.md, no extra commentary"
}
--- END SESSION ---
```

Tell the user where to paste each:

| Agent | URL | Notes |
| --- | --- | --- |
| ChatGPT | `https://chat.openai.com` | New chat. Default model. |
| Gemini  | `https://gemini.google.com` | Toggle **Deep Research** for research-shaped tasks. |
| Grok    | `https://grok.com` or `https://x.com/i/grok` | Ask Grok to cite recent X posts for social packets. |
| Codex   | ChatGPT Codex mode, `https://codex.openai.com`, or local Codex CLI | Use whichever Codex surface the user prefers; don't double up with ChatGPT in the same chat. |
| Claude  | this Claude Code session | Claude writes its own response inline using `agent-response.md`. Save directly to `turn1/claude.md`. |

User pastes replies back as:

```
--- BEGIN REPLY: <Agent> ---
<reply text — must be the filled agent-response.md template>
--- END REPLY ---
```

Save each reply verbatim to `runs/<run-id>/turn1/<agent>.md`. Optional: also save the raw paste to `runs/<run-id>/raw/turn1-<agent>.txt`.

After all turn-1 files land, write a one-paragraph summary of each into `shared_context.md` § Turn 1 (in alphabetical order by agent name).

## Turn 1 — dispatch (semi-auto mode, Playwright MCP)

Per agent:

```
browser_navigate    →  <session home URL>
browser_snapshot    →  verify authenticated state (no "Sign in" CTA)
browser_click       →  "New chat" affordance
browser_type        →  combined prompt (brief + role instructions + template request)
browser_click       →  send
browser_wait_for    →  reply stream ends (poll until visible "stop generating" disappears or 30s no-change)
browser_snapshot    →  read rendered reply
```

Save the rendered reply (markdown only — strip UI chrome) to `runs/<run-id>/turn1/<agent>.md`. If the page's accessibility tree is not in markdown shape, normalize before saving.

**Detection rules** (any of these → halt and mark session `unavailable`):
- "Verify you are human" / "Are you a robot"
- "You've sent too many messages" / "Rate limit"
- "Sign in" affordance reappears
- A CAPTCHA frame is mounted
- A forced-update / forced-restart browser dialog appears

Headed only. ≤30 messages per session per hour. One conversation per session per run.

## Webclaw — read-only evidence layer (applies during Step 1b of the workflow)

Webclaw v0 ([[14 - Webclaw Plan]]) is the read-only web evidence tool that lives **upstream** of the council. It does **not** participate in the council as a tier — it produces structured cited artifacts that the moderator quotes into `shared_context.md` § Memory hit.

**Binding rules for Webclaw use inside a council run:**

- **Read-only.** Webclaw is GET-only. The moderator never invokes Webclaw against form-submission, login, or stateful URLs. v0 has no action surface — if a workflow step "needs" an action, that step is out of scope until Autobrowse (Layer B) ships.
- **Artifacts, not answers.** Webclaw output is **evidence** the council reads as context. The agents (Tier 1–3) do not call Webclaw themselves and do not get raw HTML. They see the brief's quoted excerpts + citation metadata only.
- **No agent invokes Webclaw directly.** Only Claude Code (the moderator) calls the Webclaw CLI. ChatGPT / Gemini / Grok / Codex consume Webclaw artifacts exclusively through `shared_context.md` § Memory hit.
- **Never against AI-chat surfaces.** Webclaw's pre-flight refuses `chat.openai.com`, `chatgpt.com`, `gemini.google.com`, `grok.com`, `x.com`, `claude.ai`. The moderator must not attempt to work around this — council surfaces are not research targets.
- **Never against Helix.** Webclaw's pre-flight refuses any URL containing `helix`, `[sol]`, `[f2p]`, `[meta]`. The moderator does not re-attempt with a different tool.
- **No secrets in.** Webclaw's pre-flight refuses URLs containing secret-shaped substrings (`sk-...`, `xai-...`, `AIza...`, AWS access keys). The moderator does not pass a URL through Webclaw if the URL itself carries a key or token.
- **Manual fallback first-class.** When Webclaw returns `manual_required`, `auth_required`, `refused_robots`, `captcha`, `unparseable`, `timeout`, `rate_limited`, or `network`, the moderator records the failure in the brief and falls back to the existing manual paste path. Webclaw failure is not a council failure.
- **Quoting discipline.** The moderator quotes verbatim ≤200-word excerpts from Webclaw artifacts into `shared_context.md`. No paraphrasing of the source page; paraphrase belongs to the agents' synthesis.

**Failure-flag handling (canonical):**

| Webclaw flag | Moderator action |
| --- | --- |
| `ok` | Quote citation block + excerpt into `shared_context.md`. Reference artifact path. |
| `manual_required` | Log flag; tell user to fetch the URL by hand and paste back. |
| `auth_required` | Log flag; URL is auth-walled. Webclaw does not log in. |
| `refused_robots` | Log flag; do **not** attempt another tool. |
| `captcha` | Log flag; halt the URL (anti-bot fired). |
| `unparseable` | Log flag; consider whether the URL is even useful — the page may just be thin. |
| `timeout` / `network` | Log flag; manual fallback or retry once at moderator's discretion. |
| `rate_limited` | Log flag; back off; do not retry within the same council run. |

**What Webclaw is NOT:**

- Not a council member. Webclaw is a tool. The hierarchy (Codex → ChatGPT → Gemini/Grok → Claude) is unchanged by Webclaw's existence.
- Not a search engine. v0 `search` always returns `manual_required` — the moderator dispatches the search via Gemini Deep Research in the council itself.
- Not a summarizer. v0 `summarize` does deterministic section-ranking by focus keywords; it does not call an LLM. LLM summarization remains ChatGPT's job in the synthesis stage.
- Not a crawler. Webclaw fetches the URLs the moderator gives it. `links_found` is recorded but never followed.
- Not an authenticated reader. If a page redirects to a login, Webclaw halts with `auth_required` and the moderator does not retry.

See `~/AI-Agent-Setup/.claude/skills/webclaw.md` for invocation mechanics. See [[14 - Webclaw Plan]] for the full artifact contract.

---

## Round-Robin mode — flow selection (apply before Turn 1 dispatch)

As of 2026-05-11, council runs default to **round-robin** (T1 → T2 → T3 → T4 → Codex gate → Claude plan) unless the brief explicitly says otherwise.

Selection rule:

```
if brief.mode == "compact":
    flow_mode = compact      # T1 + T2 + synthesis only
elif brief.stakes == "low" and brief.convergence_hint == "high":
    flow_mode = compact      # record reason in shared_context § Mode-decision
else:
    flow_mode = round-robin  # default
```

Print the chosen `flow_mode` in one line before any dispatch. Grandfather rule: a run started before 2026-05-11 keeps its original compact flow even if continued later.

`mkdir` for round-robin runs adds two extra subdirs:

```
mkdir -p "$RUN_DIR/turn1" "$RUN_DIR/turn2" "$RUN_DIR/turn3" "$RUN_DIR/turn4" "$RUN_DIR/raw"
```

Skip the `turn3/` + `turn4/` dirs (and the corresponding dispatch sections below) when `flow_mode == compact`.

## Turn 2 — dispatch (cross-review)

Build a per-agent peer bundle:

```
PEERS=( $(ls "$RUN_DIR/turn1/" | sort | grep -v "<this-agent>.md") )
PEER_BUNDLE="$RUN_DIR/turn2/_packet-<agent>.md"
{
  echo "# Cross-review packet for <agent>"
  echo
  echo "## Brief"
  cat "$RUN_DIR/council-brief.md"
  echo
  echo "## Your own turn-1"
  cat "$RUN_DIR/turn1/<agent>.md"
  echo
  echo "## Peer turn-1s (alphabetical)"
  for p in "${PEERS[@]}"; do
    echo
    echo "### Peer: $p"
    cat "$RUN_DIR/turn1/$p"
  done
  echo
  echo "## Template to fill"
  cat ~/AI-Agent-Setup/tools/ai-council/templates/cross-review.md
} > "$PEER_BUNDLE"
```

Dispatch the bundle to each agent (manual: paste-block; semi-auto: type the bundle into a new chat in the same session). The agent fills the `cross-review.md` template and returns it.

Save each return to `runs/<run-id>/turn2/<agent>.md`. Delete the `_packet-<agent>.md` scratch file after dispatch (it's reproducible from the run folder anyway).

**Quote-verify after each cross-review lands.** Every peer quote inside `turn2/<agent>.md` must be a literal substring of the named peer's `turn1/<peer>.md`. If a quote does not match:
1. Re-prompt the agent once with the exact peer text in scope.
2. If still mismatched, set `hallucinated_attribution: true` in `shared_context.md` and continue. The synthesis must surface this.

Append a one-paragraph summary of each `turn2/<agent>.md` into `shared_context.md` § Turn 2.

## Turn 3 — dispatch (rebuttal) — round-robin only

Skip this section entirely when `flow_mode == compact`.

Build a per-agent rebuttal packet:

```
PEERS=( $(ls "$RUN_DIR/turn2/" | sort | grep -v "<this-agent>.md") )
PEER_BUNDLE="$RUN_DIR/turn3/_packet-<agent>.md"
{
  echo "# Rebuttal packet for <agent>"
  echo
  echo "## Brief"
  cat "$RUN_DIR/council-brief.md"
  echo
  echo "## Your own turn-1"
  cat "$RUN_DIR/turn1/<agent>.md"
  echo
  echo "## Your own turn-2"
  cat "$RUN_DIR/turn2/<agent>.md"
  echo
  echo "## Peer turn-2s (alphabetical) — read these to find critiques aimed at YOU"
  for p in "${PEERS[@]}"; do
    echo
    echo "### Peer: $p"
    cat "$RUN_DIR/turn2/$p"
  done
  echo
  echo "## Template to fill"
  cat ~/AI-Agent-Setup/tools/ai-council/templates/rebuttal.md
} > "$PEER_BUNDLE"
```

Dispatch (manual: paste-block; semi-auto: type into a new chat in the same session). The agent fills the `rebuttal.md` template and returns it.

Save each return to `runs/<run-id>/turn3/<agent>.md`. Delete the `_packet-<agent>.md` scratch file after dispatch (reproducible from the run folder).

**Quote-verify after each rebuttal lands.** Every peer-turn-2 quote inside `turn3/<agent>.md` must be a literal substring of the named peer's `turn2/<peer>.md`. Mismatch → re-prompt once with exact peer text; if still mismatched, flag `paraphrase_drift` or `hallucinated_attribution` per the lesson learned in the first real run (paraphrase drift is content-faithful word substitution; hallucinated attribution is fabrication).

Append a one-paragraph summary of each `turn3/<agent>.md` into `shared_context.md` § Turn 3.

## Turn 4 — dispatch (final position update) — round-robin only

Skip this section entirely when `flow_mode == compact`.

Build a per-agent final-position packet:

```
PEERS=( $(ls "$RUN_DIR/turn3/" | sort | grep -v "<this-agent>.md") )
PEER_BUNDLE="$RUN_DIR/turn4/_packet-<agent>.md"
{
  echo "# Final-position packet for <agent>"
  echo
  echo "## Brief"
  cat "$RUN_DIR/council-brief.md"
  echo
  echo "## Your own turn-1 / turn-2 / turn-3 (refresher)"
  cat "$RUN_DIR/turn1/<agent>.md"
  cat "$RUN_DIR/turn2/<agent>.md"
  cat "$RUN_DIR/turn3/<agent>.md"
  echo
  echo "## Peer turn-3 rebuttals (alphabetical) — read how others responded to critique"
  for p in "${PEERS[@]}"; do
    echo
    echo "### Peer: $p"
    cat "$RUN_DIR/turn3/$p"
  done
  echo
  echo "## Template to fill"
  cat ~/AI-Agent-Setup/tools/ai-council/templates/final-position.md
} > "$PEER_BUNDLE"
```

Dispatch and capture. Save to `runs/<run-id>/turn4/<agent>.md`. Same quote-verify rule (peer-turn-3 quotes must literally match).

Append a one-paragraph summary of each `turn4/<agent>.md` into `shared_context.md` § Turn 4. **Compute the turn-1 → turn-4 position delta per agent** and record it in the same section: each agent is `same` (held) or `shifted` (recommendation differs from turn-1). This delta feeds the output contract's `position_deltas` field.

## Vote pass — dispatch (optional)

Only if the workflow's vote-trigger conditions hold (see workflow Step 8). Per agent, dispatch a short prompt asking for the YAML block defined in [[12]] § Voting / ranking loop:

```yaml
- agent: <agent>
  scores:
    correctness: 0-3
    risk_awareness: 0-3
    actionability: 0-3
    cite_quality: 0-3   # null if not applicable
  best_pick: <agent>
  best_pick_reason: <one sentence>
  worst_pick: <agent>
  worst_pick_reason: <one sentence>
```

Collect all blocks into a single `runs/<run-id>/vote.md`. **Claude (not any agent) tallies.** Tie-breaks: higher `cite_quality` → Codex's vote → Claude's chair vote (must be recorded in synthesis if chair vote was used).

## Synthesis — three-stage (mechanics)

```
cp ~/AI-Agent-Setup/tools/ai-council/templates/final-synthesis.md \
   "$RUN_DIR/final-synthesis.md"
```

Synthesis is **three stages** following the hierarchy. Claude (moderator) holds the pen at every stage; authority is split.

### 9a — ChatGPT-coordinated draft (Tier 2)

Build a "draft synthesis" packet for ChatGPT:

```
PACKET="$RUN_DIR/_draft-synthesis-packet.md"
{
  echo "# Draft synthesis packet for ChatGPT"
  echo
  echo "Role: workflow + prompt + research manager (Tier 2)."
  echo "Task: produce the pre-Codex draft synthesis. Codex will then approve, request changes, or block."
  echo
  echo "## Brief"; cat "$RUN_DIR/council-brief.md"
  echo
  echo "## Turn 1 (alphabetical)"
  for f in "$RUN_DIR"/turn1/*.md; do echo; echo "### $(basename "$f")"; cat "$f"; done
  echo
  echo "## Turn 2 (alphabetical)"
  for f in "$RUN_DIR"/turn2/*.md; do echo; echo "### $(basename "$f")"; cat "$f"; done
  echo
  # Round-robin additions (skip if compact):
  if [ -d "$RUN_DIR/turn3" ] && [ -n "$(ls "$RUN_DIR/turn3" 2>/dev/null)" ]; then
    echo "## Turn 3 — rebuttals (alphabetical)"
    for f in "$RUN_DIR"/turn3/*.md; do echo; echo "### $(basename "$f")"; cat "$f"; done
  fi
  if [ -d "$RUN_DIR/turn4" ] && [ -n "$(ls "$RUN_DIR/turn4" 2>/dev/null)" ]; then
    echo
    echo "## Turn 4 — final positions (alphabetical) — PRIMARY INPUT for the draft"
    for f in "$RUN_DIR"/turn4/*.md; do echo; echo "### $(basename "$f")"; cat "$f"; done
  fi
  [ -f "$RUN_DIR/vote.md" ] && { echo; echo "## Vote tally"; cat "$RUN_DIR/vote.md"; }
  echo
  echo "## Draft sections to produce (verbatim into final-synthesis.md § 1)"
  echo "- One-sentence decision"
  echo "- Top dissent + agent name (or 'none — convergence')"
  echo "- Per-agent verdict line"
  echo "- Gemini factual corrections (bulleted)"
  echo "- Surviving Grok edge cases (bulleted)"
  echo "- Confidence + convergence + unresolved flags"
} > "$PACKET"
```

Dispatch the packet to ChatGPT (manual paste-block or semi-auto via Playwright MCP). Save the returned draft verbatim into `final-synthesis.md` § 1.

If ChatGPT is `unavailable`, Claude (moderator-mode) produces the draft inline and flags `chatgpt_unavailable: yes` in the synthesis.

### 9b — Codex approval gate (Tier 1, binding)

Build the approval packet for Codex:

```
GATE_PACKET="$RUN_DIR/_codex-gate-packet.md"
{
  echo "# Codex approval gate"
  echo
  echo "Role: chief technical manager / final reviewer (Tier 1)."
  echo "Task: read the draft synthesis below and return a binding verdict."
  echo
  echo "## Draft synthesis to review"
  awk '/^## 1\./,/^## 2\./' "$RUN_DIR/final-synthesis.md"   # § 1 only
  echo
  echo "## Verdict shape (required)"
  echo "verdict: approved | changes-requested | blocked"
  echo "conditions: <one paragraph; required if changes-requested or blocked>"
  echo "codex_override: yes | no   # did you bypass ChatGPT for a Tier-3 follow-up?"
  echo "reasoning: <one paragraph>"
} > "$GATE_PACKET"
```

Dispatch to Codex via its native CLI (or browser fallback if CLI unavailable). Save the returned verdict verbatim into `final-synthesis.md` § 2.

**Branching on verdict:**

- `approved` → continue to 9c.
- `changes-requested` → loop back to 9a ONCE. Re-dispatch the draft packet to ChatGPT with Codex's conditions appended. After the revision, re-run 9b. A **second** `changes-requested` escalates to the user as `unresolved`; the workflow halts.
- `blocked` → halt the workflow. `final-synthesis.md` is saved with the gate populated, no execution plan. Surface to the user.
- Codex `unavailable` → save the synthesis with `gate: pending-codex` (do NOT populate § 3). The user decides next steps.

### 9c — Claude Code execution plan (Tier 4, only if approved)

Only fill if `final-synthesis.md` § 2 verdict is `approved`. Claude writes § 3 directly (no dispatch needed — Claude is Tier 4 and this is its own role).

Required content:
- Exact next step (one sentence).
- Files that will change (absolute paths or repo-relative).
- Reversal recipe (one line; "irreversible" if applicable).
- Post-execution checklist (`git status`, tests, Obsidian log).

Claude does **not** execute during this workflow — the workflow ends after § 4 (metadata) is written. The user triggers execution as a separate step after reading the synthesis.

### 9d — Synopsis to `shared_context.md`

Append a one-paragraph synopsis of `final-synthesis.md` (citing Codex's verdict and ChatGPT's draft summary) into `shared_context.md` § Final synthesis.

## Logging — Obsidian

Use the `obsidian-log` skill:

- Setup-level → [[04 - Installation Log]] entry.
- Architecture-level (about the council itself) → [[12 - Shared Council Room Protocol]] § Decisions.
- Project-level → relevant project journal.

Required fields in the Obsidian entry:
- `Mode:` `manual | semi-auto`
- `Run folder:` absolute path
- One-line `Decision:`
- One-line `Top dissent:` (or `none — convergence`)
- `Memory hit:` (vault path or `none`)
- `Roster:` agent: ok/unavailable map

Re-index the vault so the next council run can retrieve this decision via `mcp__obsidian-mind__search_memory`.

---

## Input contract

```yaml
task: string                    # one sentence
task_type: enum                 # repo|research|content|university|gamedev|personal (never helix)
stakes: low | medium | high
reversibility: reversible | gated | irreversible
context_files: list[string]     # absolute paths; must not include Helix paths
context_text: string            # optional inline context; ≤8KB
roster: list[string]            # default: all five (ChatGPT, Gemini, Grok, Codex, Claude); availability checked per run
mode: auto | manual | semi-auto
flow_mode: auto | round-robin | compact     # auto = round-robin unless stakes==low + convergence_hint==high
convergence_hint: low | medium | high       # optional brief-level signal for compact early-exit
vote_pass: auto | yes | no
```

## Output contract

```yaml
run_id: string                 # <ISO-timestamp>--<slug>
mode: manual | semi-auto
flow_mode: round-robin | compact
turns_run: [1, 2]              # compact
# turns_run: [1, 2, 3, 4]      # round-robin
position_deltas:               # round-robin only — per-agent turn-1 → turn-4 shift
  Codex:   { initial: string, final: string, shift: same | shifted }
  ChatGPT: { initial: string, final: string, shift: same | shifted }
  Gemini:  { initial: string, final: string, shift: same | shifted }
  Grok:    { initial: string, final: string, shift: same | shifted }
  Claude:  { initial: string, final: string, shift: same | shifted }
hierarchy:
  tier1_final_reviewer: Codex
  tier2_workflow_manager: ChatGPT
  tier3_research: [Gemini, Grok]
  tier4_executor: Claude Code
roster_status:
  Codex:   ok | unavailable
  ChatGPT: ok | unavailable
  Gemini:  ok | unavailable
  Grok:    ok | unavailable
  Claude:  ok
decision: string                  # drafted by ChatGPT (or Claude if ChatGPT unavailable)
codex_gate: approved | changes-requested | blocked | pending-codex
codex_conditions: string | null
codex_override: yes | no
top_dissent: { agent: string | null, reason: string | null }
vote_pass: yes | no
convergence: yes | no
unresolved: yes | no
factual_corrections: list
edge_cases: list[string]
execution_plan_populated: yes | no   # only `yes` if codex_gate == approved
next_step: string
run_folder: string             # absolute path
obsidian_note: string          # absolute path
memory_hit: string | none
```

---

## Logging contract

After every run:

- `~/AI-Agent-Setup/tools/ai-council/runs/<run-id>/` — run folder (gitignored).
- Obsidian prose record via `obsidian-log`.
- The synthesis is the canonical artifact; everything else in the run folder is evidence.

---

## Boundaries

- Does **not** install Playwright MCP, Autobrowse, or any other dependency. Install is a separate, user-approved step.
- Does **not** call APIs. No OpenRouter. No paid keys.
- Does **not** drive Helix sessions. Helix work uses its own per-workspace setup.
- Does **not** ratify destructive in-browser actions (delete chat, change settings, send DM). Stop at the gate; ask the user.
- Does **not** persist cookies or tokens outside the per-session profile dir (cookies live under `~/AI-Agent-Setup/tools/browser-orchestration/profiles/`, not under `ai-council/`).
- Does **not** run headless against logged-in AI chats. Headed only.
- Does **not** loop. One round of cross-review, optional one vote pass, one synthesis. No iterative debate.

---

## Related

- Workflow: `~/AI-Agent-Setup/.claude/workflows/shared-council-room.md`
- Workflow: `~/AI-Agent-Setup/.claude/workflows/browser-ai-routing.md` (sequential transport this rides on)
- Workflow: `~/AI-Agent-Setup/.claude/workflows/ai-council-runtime.md` (API-side equivalent; not used by this skill)
- Skill: `~/AI-Agent-Setup/.claude/skills/browser-session-routing.md` (transport mechanics)
- Skill: `~/AI-Agent-Setup/.claude/skills/council-routing.md` (task-type classification)
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-memory-lookup.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-log.md`
- Plan: [[12 - Shared Council Room Protocol]]
- Plan: [[13 - Model Connector Registry]] — per-agent connector type / memory sources / rate caps (canonical reference).
- Plan: [[10 - Browser Session Orchestration Plan]]
- Plan: [[11 - Future Automation Layers]]
- Templates: `~/AI-Agent-Setup/tools/ai-council/templates/`
- Runs: `~/AI-Agent-Setup/tools/ai-council/runs/`
- Log: [[04 - Installation Log]]
