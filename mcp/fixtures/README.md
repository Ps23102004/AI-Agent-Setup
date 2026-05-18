# MCP Fixtures (inert)

Inert sample data for MCP server development and tests. **Fixtures are static
JSON — they are not live data and not runnable.** They exist so the Phase 2D
read-only servers can be tested against known shapes, and so the read-only
contract can be proven (an attempted mutation must fail closed).

## Rules

- Fixtures are read-only sample **shapes**, not real system data.
- No secrets, tokens, credentials, or private note contents in any fixture.
- A fixture never triggers behavior — it is data a test reads.

## Contents

- `sample-read-only-response.json` — an example of a read-only tool response
  shape (a `gitnexus-status.index` result), matching `../contracts/read-only-tool-contracts.md`.

## Phase 2D

Each Phase 2D read-only server will add its own fixtures here plus tests that
assert: (1) read-only tools return the contracted shape, and (2) any mutating
or unsupported call fails closed with an error and no side effect.
