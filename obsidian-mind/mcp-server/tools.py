"""Tool implementations for the Obsidian Mind MCP server and CLI fallback.

Pure-Python — no MCP SDK dependency. The four exported functions match the
public contract: `search_memory`, `search_memory_folder`, `list_indexed_folders`,
`memory_status`.

Both `server.py` (MCP) and `cli.py` (subprocess-friendly JSON CLI) call into here.
"""
from __future__ import annotations

import sys
from collections import Counter
from pathlib import Path

# Make `indexer.*` importable regardless of CWD.
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import lancedb

from indexer.embed import embed
from indexer.index import DEFAULT_DB, TABLE_NAME, _list_table_names

RRF_C = 60
HYBRID_DEPTH = 20
HELIX_FOLDER = "04 - Project Helix"


def _open_table():
    if not DEFAULT_DB.exists():
        raise RuntimeError(
            f"Obsidian Mind DB not found at {DEFAULT_DB}. Run `scripts/rebuild.py` first."
        )
    db = lancedb.connect(str(DEFAULT_DB))
    if TABLE_NAME not in _list_table_names(db):
        raise RuntimeError(f"Table '{TABLE_NAME}' missing in {DEFAULT_DB}.")
    return db.open_table(TABLE_NAME)


def _row_to_result(r: dict) -> dict:
    """Trim a LanceDB row to a stable result shape for callers."""
    return {
        "rel_path": r.get("rel_path"),
        "folder": r.get("folder"),
        "title": r.get("title"),
        "heading_trail": r.get("heading_trail"),
        "chunk_index": r.get("chunk_index"),
        "text": r.get("text"),
        "snippet": (r.get("text") or "")[:300],
        "cosine_distance": r.get("_distance"),
        "bm25_score": r.get("_score"),
        "rrf_score": r.get("_fused"),
        "rank_dense": r.get("_rank_dense"),
        "rank_fts": r.get("_rank_fts"),
    }


def _filters(helix: bool, folders: list[str] | None) -> list[str]:
    f: list[str] = []
    if folders:
        in_list = ", ".join("'" + s.replace("'", "''") + "'" for s in folders)
        f.append(f"folder IN ({in_list})")
    # If a folder list explicitly includes Helix, treat that as the explicit opt-in.
    explicit_helix_in_folders = folders and HELIX_FOLDER in folders
    if not helix and not explicit_helix_in_folders:
        f.append(f"folder != '{HELIX_FOLDER}'")
    return f


def _apply(query, f: list[str]):
    if f:
        query = query.where(" AND ".join(f))
    return query


def _dense(table, query_text: str, k: int, f: list[str]) -> list[dict]:
    vec = embed(query_text)
    q = table.search(vec).metric("cosine").limit(k)
    return _apply(q, f).to_list()


def _fts(table, query_text: str, k: int, f: list[str]) -> list[dict]:
    q = table.search(query_text, query_type="fts").limit(k)
    return _apply(q, f).to_list()


def _rrf(dense_rows: list[dict], fts_rows: list[dict], k: int) -> list[dict]:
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
    out: list[dict] = []
    for rid, fused in sorted(scores.items(), key=lambda x: -x[1])[:k]:
        rec = dict(payload[rid])
        rec["_fused"] = fused
        rec["_rank_dense"] = rank_dense.get(rid)
        rec["_rank_fts"] = rank_fts.get(rid)
        out.append(rec)
    return out


def _search(table, query_text: str, limit: int, mode: str,
            helix: bool, folders: list[str] | None) -> list[dict]:
    f = _filters(helix, folders)
    if mode == "dense":
        rows = _dense(table, query_text, limit, f)
    elif mode == "fts":
        try:
            rows = _fts(table, query_text, limit, f)
        except Exception as e:
            raise RuntimeError(f"FTS search failed (was the FTS index built?): {e!r}") from e
    elif mode == "hybrid":
        dense_rows = _dense(table, query_text, HYBRID_DEPTH, f)
        try:
            fts_rows = _fts(table, query_text, HYBRID_DEPTH, f)
        except Exception:
            fts_rows = []
        rows = _rrf(dense_rows, fts_rows, limit)
    else:
        raise ValueError(f"unknown mode: {mode!r} (expected dense|fts|hybrid)")
    return [_row_to_result(r) for r in rows]


# ---------- public tool surface ----------

def search_memory(query: str, limit: int = 5, mode: str = "hybrid",
                  helix: bool = False) -> list[dict]:
    """Search the Obsidian Mind index across all non-Helix folders by default.

    Args:
        query: natural-language query.
        limit: max results to return.
        mode: "dense" | "fts" | "hybrid". Hybrid (default) is BM25+cosine via RRF.
        helix: if True, allow `04 - Project Helix` chunks in results. Default False.

    Returns:
        List of result dicts with rel_path, folder, title, heading_trail, chunk_index,
        text, snippet, and (where applicable) cosine_distance / bm25_score / rrf_score.
    """
    table = _open_table()
    return _search(table, query, limit, mode, helix=helix, folders=None)


def search_memory_folder(query: str, folder: str, limit: int = 5,
                         mode: str = "hybrid") -> list[dict]:
    """Search a specific indexed folder.

    Args:
        folder: exact folder label as stored in the index (e.g. "AI Setup",
            "05 - AI Workflow", "04 - Project Helix"). Passing the Helix folder
            here counts as the explicit opt-in.

    Other args match `search_memory`.
    """
    table = _open_table()
    return _search(table, query, limit, mode, helix=False, folders=[folder])


def list_indexed_folders() -> list[dict]:
    """Return one entry per folder currently in the index, with chunk + file counts."""
    table = _open_table()
    arr = table.to_arrow()
    folders = arr.column("folder").to_pylist()
    paths = arr.column("rel_path").to_pylist()
    chunk_counts = Counter(folders)
    files_by_folder: dict[str, set[str]] = {}
    for f, p in zip(folders, paths):
        files_by_folder.setdefault(f, set()).add(p)
    out = []
    for f in sorted(chunk_counts):
        out.append({
            "folder": f,
            "chunks": chunk_counts[f],
            "files": len(files_by_folder.get(f, set())),
        })
    return out


def memory_status() -> dict:
    """Return index health, totals, and configuration summary."""
    table = _open_table()
    arr = table.to_arrow()
    folders = sorted(set(arr.column("folder").to_pylist()))
    files = len(set(arr.column("rel_path").to_pylist()))
    return {
        "db_path": str(DEFAULT_DB),
        "table": TABLE_NAME,
        "rows": arr.num_rows,
        "files": files,
        "folders": folders,
        "vector_dim": 768,
        "embed_model": "nomic-embed-text",
        "embed_endpoint": "http://localhost:11434/api/embeddings",
        "search_modes": ["dense", "fts", "hybrid"],
        "default_mode": "hybrid",
        "rrf_c": RRF_C,
        "hybrid_depth": HYBRID_DEPTH,
        "helix_excluded_by_default": True,
        "helix_indexed": HELIX_FOLDER in folders,
    }
