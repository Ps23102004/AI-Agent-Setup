"""CLI: search the Obsidian Mind index.

Three modes:
    --mode dense   — vector search (cosine) only
    --mode fts     — BM25-style full-text search only
    --mode hybrid  — run both, fuse with Reciprocal Rank Fusion (default)

Usage:
    python scripts/search.py "AI Council role routing" --limit 5
    python scripts/search.py "Claude Cursor" --mode dense --limit 5
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import lancedb

from indexer.embed import embed
from indexer.index import DEFAULT_DB, DEFAULT_LOGS, TABLE_NAME, _list_table_names

# RRF (Reciprocal Rank Fusion) constant. Standard default from Cormack et al.
RRF_C = 60
# Per-branch retrieval depth before fusion. Larger = better recall at small cost.
HYBRID_DEPTH = 20


def _apply_filters(query, args):
    filters: list[str] = []
    if args.folders:
        in_list = ", ".join(f"'{f}'" for f in args.folders)
        filters.append(f"folder IN ({in_list})")
    if not args.helix:
        filters.append("folder != '04 - Project Helix'")
    if filters:
        query = query.where(" AND ".join(filters))
    return query


def _dense_search(table, vec, k: int, args) -> list[dict]:
    q = table.search(vec).metric("cosine").limit(k)
    q = _apply_filters(q, args)
    return q.to_list()


def _fts_search(table, text: str, k: int, args) -> list[dict]:
    q = table.search(text, query_type="fts").limit(k)
    q = _apply_filters(q, args)
    return q.to_list()


def _rrf(dense_rows: list[dict], fts_rows: list[dict], k: int) -> list[dict]:
    """Reciprocal Rank Fusion. Combines two ranked lists into one."""
    scores: dict[str, float] = {}
    rank_dense: dict[str, int] = {}
    rank_fts: dict[str, int] = {}
    payload: dict[str, dict] = {}
    for i, r in enumerate(dense_rows):
        rid = r["id"]
        scores[rid] = scores.get(rid, 0.0) + 1.0 / (RRF_C + i + 1)
        rank_dense[rid] = i + 1
        payload[rid] = r
    for i, r in enumerate(fts_rows):
        rid = r["id"]
        scores[rid] = scores.get(rid, 0.0) + 1.0 / (RRF_C + i + 1)
        rank_fts[rid] = i + 1
        payload.setdefault(rid, r)
    ordered = sorted(scores.items(), key=lambda x: -x[1])
    out: list[dict] = []
    for rid, fused in ordered[:k]:
        rec = dict(payload[rid])
        rec["_fused"] = fused
        rec["_rank_dense"] = rank_dense.get(rid)
        rec["_rank_fts"] = rank_fts.get(rid)
        out.append(rec)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Search the Obsidian Mind index.")
    parser.add_argument("query", help="Query text.")
    parser.add_argument("--limit", type=int, default=5)
    parser.add_argument("--mode", choices=["dense", "fts", "hybrid"], default="hybrid",
                        help="Retrieval mode (default: hybrid).")
    parser.add_argument("--folders", nargs="*", default=None,
                        help="Restrict to these folder labels (e.g. 'AI Setup' '05 - AI Workflow').")
    parser.add_argument("--helix", action="store_true",
                        help="Allow '04 - Project Helix' chunks in the results (default: excluded).")
    parser.add_argument("--db", default=str(DEFAULT_DB))
    args = parser.parse_args()

    db_path = Path(args.db).expanduser().resolve()
    if not db_path.exists():
        print(f"ERROR: DB not found at {db_path}. Run rebuild first.", file=sys.stderr)
        return 2

    db = lancedb.connect(str(db_path))
    if TABLE_NAME not in _list_table_names(db):
        print(f"ERROR: table '{TABLE_NAME}' not found in {db_path}.", file=sys.stderr)
        return 2
    table = db.open_table(TABLE_NAME)

    if args.mode == "dense":
        vec = embed(args.query)
        results = _dense_search(table, vec, args.limit, args)
    elif args.mode == "fts":
        results = _fts_search(table, args.query, args.limit, args)
    else:  # hybrid
        vec = embed(args.query)
        dense_rows = _dense_search(table, vec, HYBRID_DEPTH, args)
        try:
            fts_rows = _fts_search(table, args.query, HYBRID_DEPTH, args)
        except Exception as e:
            print(f"WARNING: FTS search failed ({e!r}). Falling back to dense-only.", file=sys.stderr)
            fts_rows = []
        results = _rrf(dense_rows, fts_rows, args.limit)

    DEFAULT_LOGS.mkdir(parents=True, exist_ok=True)
    log = DEFAULT_LOGS / f"search-{datetime.now().strftime('%Y-%m-%d')}.log"
    with log.open("a") as f:
        f.write(
            f"[{datetime.now().isoformat(timespec='seconds')}] "
            f"mode={args.mode} query={args.query!r} limit={args.limit} helix={args.helix} "
            f"folders={args.folders} hits={len(results)}\n"
        )

    print(f"Query: {args.query!r}")
    print(f"Mode:  {args.mode}")
    print(f"Hits:  {len(results)}\n")
    for i, r in enumerate(results, 1):
        if args.mode == "dense":
            score_label = f"cosine: {r.get('_distance', 0.0):.4f}"
        elif args.mode == "fts":
            score_label = f"bm25: {r.get('_score', 0.0):.4f}"
        else:
            ranks = []
            if r.get("_rank_dense"):
                ranks.append(f"d#{r['_rank_dense']}")
            if r.get("_rank_fts"):
                ranks.append(f"f#{r['_rank_fts']}")
            score_label = f"rrf: {r.get('_fused', 0.0):.5f}  ({','.join(ranks) or 'no-rank'})"
        snippet = r["text"][:260].replace("\n", " ")
        more = "…" if len(r["text"]) > 260 else ""
        print(f"{i}. {r['rel_path']}")
        print(f"   heading: {r['heading_trail'] or '(no heading)'}")
        print(f"   chunk:   {r['chunk_index']}  |  {score_label}")
        print(f"   snippet: {snippet}{more}")
        print()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
