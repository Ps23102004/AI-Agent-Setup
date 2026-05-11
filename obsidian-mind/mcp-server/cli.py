"""CLI fallback for Obsidian Mind tools — same surface as the MCP server,
no SDK required. Emits JSON so it's pipe-friendly.

Subcommands:
    search             — search_memory(query, limit, mode, helix)
    search-folder      — search_memory_folder(query, folder, limit, mode)
    list-folders       — list_indexed_folders()
    status             — memory_status()

Examples:
    python cli.py search "AI Council role routing"
    python cli.py search "Claude Cursor" --mode dense --limit 3
    python cli.py search-folder "Devtanya" --folder "03 - Projects"
    python cli.py list-folders
    python cli.py status

Also exposes `--shell-search` to delegate to `scripts/search.py` (the existing
human-facing search CLI) when text output is preferred over JSON.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import tools  # noqa: E402

SEARCH_SCRIPT = PROJECT_ROOT / "scripts" / "search.py"
PYTHON = PROJECT_ROOT / ".venv" / "bin" / "python"


def _emit(obj) -> None:
    print(json.dumps(obj, indent=2, default=str, ensure_ascii=False))


def _shell_search(query: str, limit: int, mode: str, helix: bool,
                  folders: list[str] | None) -> int:
    """Fallback path: invoke the existing scripts/search.py for human output."""
    if not SEARCH_SCRIPT.exists() or not PYTHON.exists():
        print(f"ERROR: scripts/search.py or venv python not found.", file=sys.stderr)
        return 2
    args = [str(PYTHON), str(SEARCH_SCRIPT), query, "--limit", str(limit), "--mode", mode]
    if helix:
        args.append("--helix")
    if folders:
        args.append("--folders")
        args.extend(folders)
    return subprocess.call(args)


def main() -> int:
    parser = argparse.ArgumentParser(description="Obsidian Mind CLI (JSON output).")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("search", help="search across all non-Helix folders by default")
    p.add_argument("query")
    p.add_argument("--limit", type=int, default=5)
    p.add_argument("--mode", choices=["dense", "fts", "hybrid"], default="hybrid")
    p.add_argument("--helix", action="store_true",
                   help="opt-in to Helix results (default: excluded)")
    p.add_argument("--shell", action="store_true",
                   help="delegate to scripts/search.py for human-readable output")

    pf = sub.add_parser("search-folder", help="search a single indexed folder")
    pf.add_argument("query")
    pf.add_argument("--folder", required=True)
    pf.add_argument("--limit", type=int, default=5)
    pf.add_argument("--mode", choices=["dense", "fts", "hybrid"], default="hybrid")
    pf.add_argument("--shell", action="store_true")

    sub.add_parser("list-folders", help="list every indexed folder with counts")
    sub.add_parser("status", help="index health + config summary")

    args = parser.parse_args()

    if args.cmd == "search":
        if args.shell:
            return _shell_search(args.query, args.limit, args.mode, args.helix, None)
        _emit(tools.search_memory(args.query, args.limit, args.mode, args.helix))
    elif args.cmd == "search-folder":
        if args.shell:
            return _shell_search(args.query, args.limit, args.mode,
                                 helix=("Helix" in args.folder), folders=[args.folder])
        _emit(tools.search_memory_folder(args.query, args.folder, args.limit, args.mode))
    elif args.cmd == "list-folders":
        _emit(tools.list_indexed_folders())
    elif args.cmd == "status":
        _emit(tools.memory_status())
    else:
        parser.print_help()
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
