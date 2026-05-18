# MCP Conventions (Phase 2C)

Conventions every AI-OS MCP server follows. Phase 2C defines the framework
shape; Phase 2D builds the first real (read-only) servers.

## Directory layout

```
mcp/
├── README.md                     overview
├── registry.json                 catalog of all planned servers
├── CONVENTIONS.md                this file
├── schemas/
│   └── server-manifest.schema.json   schema every manifest.stub.json conforms to
├── contracts/
│   └── read-only-tool-contracts.md   planned read-only tool I/O contracts
├── fixtures/                     inert sample response shapes
└── servers/<name>/
    ├── README.md
    └── manifest.stub.json        runnable:false until its real phase
```

## Capability classes

| Class | Meaning | Phase |
|-------|---------|-------|
| `skeleton` | Docs + manifest stub. No code. | 2A / 2C |
| `read-only` | Status / query / context. No mutation. | 2D |
| `action` | Scoped, approved, audited mutation. | 7+ (gated behind Phase 6) |

A server advances a class only after its phase's safety gate is met.

## Tool naming

- Tools are named `<server>.<verb>` — e.g. `gitnexus-status.index`.
- Read verbs only through Phase 2D: `status`, `index`, `query`, `context`,
  `get`, `list`, `recent`, `metadata`, `graph`, `node`, `models`.
- Action verbs (`run`, `write`, `dispatch`, `send`, …) are not introduced
  before Phase 7 and never without the Phase 6 safety model.

## Manifest format

Every server has a `manifest.stub.json` conforming to
`schemas/server-manifest.schema.json`. Required: `name`, `status`, `runnable`,
`capabilityClass`, `tools`, `plannedTools`, `safety`. Until a server is built,
`runnable` is `false` and `tools` is empty.

## Tool contract format

Each planned tool has a contract: `name`, `kind` (`read-only` / `advisory`),
`description`, `input` shape, `output` shape. Contracts live in
`contracts/read-only-tool-contracts.md`. They are documentation, not code.

## Inertness rule (the 2C/2D safety contract)

- A `skeleton` or `read-only` server exposes **no mutation tool**. No tool
  writes files, runs shell, sends network mutations, or performs external IO.
- A read-only server **fails closed**: an unsupported or mutating request
  returns an error, never a side effect.
- Phase 2D servers ship with tests proving the above. Inert sample shapes for
  those tests live in `fixtures/`.
- No secrets, tokens, or credentials appear in any manifest, contract, fixture,
  or registry entry.
