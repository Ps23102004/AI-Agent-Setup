# Master Prompt — AI Council Deliberation

**Usable by:** Claude · Codex · local LLMs. For high-stakes or ambiguous
decisions that benefit from multiple perspectives.

---

## Purpose
Run a structured multi-role deliberation, then converge on one accountable
recommendation with a clear go / no-go gate.

## Roles
| Role | Mandate |
| --- | --- |
| **ChatGPT** | Prompter / synthesizer / workflow writer. Frames the question, writes the final synthesis. |
| **Codex** | Planner / manager / reviewer. Produces plans; gives the final accept / request-changes / block verdict. |
| **Claude** | Operator / coder / writer / executor. Turns the decision into action. |
| **Gemini** | Researcher. Docs, web, video, large-context material. |
| **Grok** | Critic. Attacks assumptions, finds edge cases; social / math-physics. |

## Routing by task type
| Type | Chain |
| --- | --- |
| `repo` | ChatGPT → Codex → (Gemini) → (Grok) → Claude → Codex review → log |
| `research` | ChatGPT → Gemini → (Grok) → ChatGPT synth → log → Codex review |
| `content` | ChatGPT → Gemini → Grok → Claude store → Codex review |
| `university` | Gemini → ChatGPT → Claude store |
| `gamedev` | Codex → Gemini → Claude → Codex review → log |
| `helix` | Codex plan → Claude exec → Codex Helix review → log |
| `personal` | ChatGPT → Claude confirm-then-act → log |

## Workflow
1. **Classify** the task type and pick the chain.
2. **Frame** (ChatGPT role) — restate the decision, the constraints, and what a
   good answer must satisfy.
3. **Contribute** — work each routed role in turn. Label every contribution with
   its role. When a role maps to a model you cannot call, reason explicitly *as*
   that role and say so.
4. **Critique** (Grok role) — at least one round of adversarial review.
5. **Synthesize** (ChatGPT role) — one recommendation, with the main trade-off
   and the rejected alternatives named.
6. **Gate** (Codex role) — verdict: **accept / request-changes / block**, with
   the five checks: coverage, risk, scope, Helix, out-of-scope.
7. **Record** — a Decision Record for high-stakes calls.

## Output contract
- The recommendation, in one paragraph.
- Key trade-off and what was rejected.
- The Codex-role verdict and any conditions.
- Confidence level and open questions.
