"""CLI: rebuild the Obsidian Mind index for one vault folder.

Usage:
    python scripts/rebuild.py --folder "AI Setup"
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

# Add project root to sys.path so `indexer.*` imports work without an install.
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from indexer.embed import health_check
from indexer.index import DEFAULT_DB, DEFAULT_VAULT, index_folder


def main() -> int:
    parser = argparse.ArgumentParser(description="Rebuild the Obsidian Mind index for one vault folder.")
    parser.add_argument("--folder", required=True, help="Top-level folder name under the vault (e.g. 'AI Setup').")
    parser.add_argument("--vault", default=str(DEFAULT_VAULT), help=f"Vault path (default: {DEFAULT_VAULT})")
    parser.add_argument("--db", default=str(DEFAULT_DB), help=f"LanceDB path (default: {DEFAULT_DB})")
    parser.add_argument("--allow-helix", action="store_true",
                        help="Required to index any folder whose name contains 'Helix'.")
    args = parser.parse_args()

    vault = Path(args.vault).expanduser().resolve()
    folder = (vault / args.folder).resolve()
    db = Path(args.db).expanduser().resolve()

    if not folder.exists() or not folder.is_dir():
        print(f"ERROR: folder does not exist: {folder}", file=sys.stderr)
        return 2

    if "Helix" in args.folder and not args.allow_helix:
        print("ERROR: refusing to index a Helix folder without --allow-helix.", file=sys.stderr)
        return 3

    try:
        health_check()
    except Exception as e:
        print(f"ERROR: Ollama health check failed: {e}", file=sys.stderr)
        return 4

    result = index_folder(folder, vault=vault, db_path=db)
    print(
        f"\nResult: files={result['files']} chunks={result['chunks']} "
        f"embed_failures={result['embed_failures']} folder={result['folder']!r} db={result['db']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
