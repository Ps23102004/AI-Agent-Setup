"""Build (or replace) the LanceDB full-text search index over the `text` column.

Run once after the initial vector index is in place, and again whenever a rebuild
adds new rows.

Usage:
    python scripts/build_fts.py
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import lancedb

from indexer.index import DEFAULT_DB, TABLE_NAME, _list_table_names


def main() -> int:
    db_path = DEFAULT_DB
    if not db_path.exists():
        print(f"ERROR: DB not found at {db_path}. Run rebuild first.", file=sys.stderr)
        return 2

    db = lancedb.connect(str(db_path))
    if TABLE_NAME not in _list_table_names(db):
        print(f"ERROR: table '{TABLE_NAME}' not found in {db_path}.", file=sys.stderr)
        return 2
    table = db.open_table(TABLE_NAME)
    n = table.count_rows()
    print(f"Building FTS index over '{TABLE_NAME}.text' ({n} rows) at {db_path} ...")
    table.create_fts_index("text", replace=True)
    print("FTS index built.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
