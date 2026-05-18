# Local-LLM Feedback — <YYYY-MM-DD> — <rail>

> Advisory record. `retryRecommended` is a note, never an instruction —
> nothing acts on it automatically. See `README.md`.

- **Run id:** <council-run-id>
- **Rail:** <qwen | deepseek | gemma | gptoss>
- **Task kind:** <coding | quick-coding | debugging | research | planning | synthesis | summarization | memory | repo>
- **Reviewer:** <claude | codex>

## Prompt summary

<what the local model was asked to do — one or two lines>

## Response summary

<what the local model actually produced — one or two lines>

## What went wrong

- **Weakness categories:** <wrong | missing-context | hallucination | weak-pattern>
- **What did it misunderstand?** <…>
- **What context was missing?** <…>
- **Did it invent facts / files / APIs / capabilities?** <yes/no — what>
- **Was the reasoning pattern weak or incomplete?** <…>

## Better pattern

<the prompt shape / context to prime next time so the model does better>

## Retry

- **Retry recommended?** <yes / no> — *advisory only*
- **If retried, add this context:** <…>

## Reviewer notes

<free-form notes from Claude / Codex review>
