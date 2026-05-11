"""MCP server for Obsidian Mind.

Exposes four tools over stdio so Claude Code (and any MCP-aware client) can query
the local semantic-memory layer:

    search_memory(query, limit=5, mode="hybrid", helix=False)
    search_memory_folder(query, folder, limit=5, mode="hybrid")
    list_indexed_folders()
    memory_status()

Requires the `mcp` Python SDK in this venv. If absent, this script exits with
a clear install hint (the install itself is gated on user approval per the
project's safety rules).
"""
from __future__ import annotations

import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

try:
    from mcp.server.fastmcp import FastMCP  # type: ignore
except ImportError:
    print(
        "ERROR: 'mcp' Python SDK is not installed in this project venv.\n"
        "\n"
        "Project-local install (awaiting user approval — do not run unless approved):\n"
        "    ~/AI-Agent-Setup/obsidian-mind/.venv/bin/pip install 'mcp[cli]'\n"
        "\n"
        "Until then, use the CLI fallback:\n"
        "    ~/AI-Agent-Setup/obsidian-mind/.venv/bin/python "
        "~/AI-Agent-Setup/obsidian-mind/mcp-server/cli.py <subcommand>\n",
        file=sys.stderr,
    )
    raise SystemExit(2)

# Local imports (after sys.path is set up).
import tools  # type: ignore  # noqa: E402

mcp = FastMCP("obsidian-mind")


@mcp.tool()
def search_memory(query: str, limit: int = 5, mode: str = "hybrid",
                  helix: bool = False) -> list[dict]:
    """Search the Obsidian semantic memory across all non-Helix folders.

    Args:
        query: natural-language query.
        limit: max results to return (default 5).
        mode: "dense" | "fts" | "hybrid" (default "hybrid" = BM25 + cosine via RRF).
        helix: if True, allow Helix chunks in results. Default False.
    """
    return tools.search_memory(query, limit, mode, helix)


@mcp.tool()
def search_memory_folder(query: str, folder: str, limit: int = 5,
                         mode: str = "hybrid") -> list[dict]:
    """Search a specific indexed folder (e.g. 'AI Setup', '05 - AI Workflow').

    Passing '04 - Project Helix' as the folder counts as an explicit Helix opt-in.
    """
    return tools.search_memory_folder(query, folder, limit, mode)


@mcp.tool()
def list_indexed_folders() -> list[dict]:
    """List every indexed folder with its chunk and file counts."""
    return tools.list_indexed_folders()


@mcp.tool()
def memory_status() -> dict:
    """Return index health: row/file/folder counts, embedder config, defaults."""
    return tools.memory_status()


if __name__ == "__main__":
    mcp.run()  # stdio transport by default
