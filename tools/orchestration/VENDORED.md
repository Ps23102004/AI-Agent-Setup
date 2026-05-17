# Vendored third-party repos

These directories are upstream repos cloned locally as **reference / future
layers**. They are **not tracked** by this repo (see root `.gitignore`) because
each carries its own nested `.git/`. They are fully regenerable with the clone
commands below.

If you need a clean checkout, delete the directory and re-run its `git clone`,
then `git checkout` the pinned ref.

| Local path | Upstream | Pinned ref | SHA |
| --- | --- | --- | --- |
| `tools/mcp-servers/` | https://github.com/modelcontextprotocol/servers | `2026.1.26` | `a1e5a9a9b186f00462a8a2448ee041728ce052d5` |
| `tools/spec-kit/` | https://github.com/github/spec-kit | `v0.8.8` | `5b5f812b44c8c568bcfe865be1543a6ef43cc8fe` |
| `tools/orchestration/ruflo/` | https://github.com/ruvnet/ruflo | `main` (claude-flow v3.7.0-alpha.27) | `545426f605142619f4f55d7be483f84c355e8e9a` |
| `tools/orchestration/octogent-dashboard/` | https://github.com/hesamsheikh/octogent | `v0.1.0` | `07cfc4e3c7c3f9ee1fb9ceab2c89fe8715ad4254` |
| `tools/orchestration/openclaw-official/` | https://github.com/openclaw/openclaw | `main` | `12debcb05e60f3428d438198be7f1e1f36bd7c02` |

## Regenerate

```bash
cd ~/AI-Agent-Setup/tools

git clone https://github.com/modelcontextprotocol/servers mcp-servers
git -C mcp-servers checkout a1e5a9a9b186f00462a8a2448ee041728ce052d5

git clone https://github.com/github/spec-kit spec-kit
git -C spec-kit checkout v0.8.8

git clone https://github.com/ruvnet/ruflo orchestration/ruflo
git -C orchestration/ruflo checkout 545426f605142619f4f55d7be483f84c355e8e9a

git clone https://github.com/hesamsheikh/octogent orchestration/octogent-dashboard
git -C orchestration/octogent-dashboard checkout v0.1.0

git clone https://github.com/openclaw/openclaw orchestration/openclaw-official
git -C orchestration/openclaw-official checkout 12debcb05e60f3428d438198be7f1e1f36bd7c02
```

> The OpenClaw gateway runs from `orchestration/openclaw-official/dist/` via the
> launchd agent `ai.openclaw.gateway` (port 18789). RuFlo and Octogent are built
> but dormant — future orchestration layers per `.claude/CLAUDE.md`.

_Recorded 2026-05-16 during AI-OS state reconstruction (Phase 3)._
