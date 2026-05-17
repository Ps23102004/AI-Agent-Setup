"""Index a folder of the Obsidian vault into LanceDB.

The vault is read-only. The index lives under ~/AI-Agent-Setup/obsidian-mind/memory-db/.
"""
from __future__ import annotations

import fnmatch
import hashlib
from datetime import datetime
from pathlib import Path

import lancedb
import pyarrow as pa
from tqdm import tqdm

from .chunk import chunk_file
from .embed import embed, VECTOR_DIM

DEFAULT_VAULT = Path("/Users/parthsingh/AI-Brain/Obsidian-Vault")
DEFAULT_DB = Path("~/AI-Agent-Setup/obsidian-mind/memory-db/index.lance").expanduser()
DEFAULT_LOGS = Path("~/AI-Agent-Setup/obsidian-mind/logs").expanduser()
TABLE_NAME = "chunks"

EXCLUDE_DIRS = {".obsidian", "graphify-out", "11 - Archive", ".git", ".venv"}
EXCLUDE_FILE_PATTERNS = [
    ".env*",
    "*.secret",
    "secrets.*",
    "*_secrets*",
    "*api_key*",
    "*apikey*",
    "*.pem",
    "*.key",
]

SCHEMA = pa.schema([
    pa.field("id", pa.string()),
    pa.field("rel_path", pa.string()),
    pa.field("abs_path", pa.string()),
    pa.field("folder", pa.string()),
    pa.field("title", pa.string()),
    pa.field("heading_trail", pa.string()),
    pa.field("chunk_index", pa.int32()),
    pa.field("mtime", pa.float64()),
    pa.field("text", pa.string()),
    pa.field("vector", pa.list_(pa.float32(), VECTOR_DIM)),
])


def is_excluded(path: Path, vault: Path) -> bool:
    """Path-based exclusion. Returns True if the file should not be indexed."""
    try:
        rel = path.relative_to(vault)
    except ValueError:
        return True
    for part in rel.parts[:-1]:
        if part in EXCLUDE_DIRS:
            return True
    name = path.name.lower()
    for pat in EXCLUDE_FILE_PATTERNS:
        if fnmatch.fnmatch(name, pat.lower()):
            return True
    return False


def _iter_markdown(folder: Path, vault: Path):
    for p in sorted(folder.rglob("*.md")):
        if is_excluded(p, vault):
            continue
        yield p


def _make_id(rel_path: str, chunk_index: int) -> str:
    h = hashlib.sha1(f"{rel_path}::{chunk_index}".encode("utf-8")).hexdigest()[:16]
    return f"{rel_path}::{chunk_index}::{h}"


def _list_table_names(db) -> list[str]:
    """Normalize lancedb 0.30's paginated `ListTablesResponse` to a plain list of names."""
    raw = db.list_tables()
    if hasattr(raw, "tables"):
        return list(getattr(raw, "tables") or [])
    if isinstance(raw, (list, tuple)):
        if raw and isinstance(raw[0], tuple):
            return list(dict(raw).get("tables", []))
        return [str(x) for x in raw]
    return []


def _connect_table(db_path: Path):
    db_path.parent.mkdir(parents=True, exist_ok=True)
    db = lancedb.connect(str(db_path))
    if TABLE_NAME in _list_table_names(db):
        return db, db.open_table(TABLE_NAME)
    table = db.create_table(TABLE_NAME, schema=SCHEMA)
    return db, table


def _folder_label(folder: Path, vault: Path) -> str:
    if folder == vault:
        return folder.name
    return folder.relative_to(vault).parts[0]


def index_folder(folder: Path, *, vault: Path = DEFAULT_VAULT,
                 db_path: Path = DEFAULT_DB, logs_path: Path = DEFAULT_LOGS) -> dict:
    """Index one top-level vault folder. Replaces existing rows for that folder label."""
    folder = folder.resolve()
    vault = vault.resolve()
    logs_path.mkdir(parents=True, exist_ok=True)
    log_file = logs_path / f"rebuild-{datetime.now().strftime('%Y-%m-%d')}.log"

    def log(msg: str) -> None:
        line = f"[{datetime.now().isoformat(timespec='seconds')}] {msg}"
        print(line)
        with log_file.open("a") as f:
            f.write(line + "\n")

    label = _folder_label(folder, vault)
    log(f"--- rebuild start: folder={label!r} vault={vault} ---")

    files = list(_iter_markdown(folder, vault))
    log(f"found {len(files)} markdown files (post-exclusion)")

    db, table = _connect_table(db_path)

    try:
        table.delete(f"folder = '{label.replace(chr(39), chr(39)*2)}'")
        log(f"cleared existing rows for folder={label!r}")
    except Exception as e:
        log(f"clear-existing skipped: {e!r}")

    rows: list[dict] = []
    chunk_total = 0
    embed_failures = 0
    for p in tqdm(files, desc=f"index {label}"):
        try:
            chunks = chunk_file(p)
        except Exception as e:
            log(f"chunk failed: {p} :: {e!r}")
            continue
        if not chunks:
            continue
        rel = str(p.relative_to(vault))
        mtime = p.stat().st_mtime
        for c in chunks:
            try:
                vec = embed(c.text)
            except Exception as e:
                log(f"embed failed: {rel} chunk={c.chunk_index} :: {e!r}")
                embed_failures += 1
                continue
            rows.append({
                "id": _make_id(rel, c.chunk_index),
                "rel_path": rel,
                "abs_path": str(p),
                "folder": label,
                "title": c.title,
                "heading_trail": c.heading_trail,
                "chunk_index": c.chunk_index,
                "mtime": float(mtime),
                "text": c.text,
                "vector": vec,
            })
            chunk_total += 1

    if rows:
        table.add(rows)
        log(f"wrote {len(rows)} rows to {TABLE_NAME}")

    log(f"--- rebuild end: files={len(files)} chunks={chunk_total} embed_failures={embed_failures} db={db_path} ---")
    return {
        "files": len(files),
        "chunks": chunk_total,
        "embed_failures": embed_failures,
        "db": str(db_path),
        "folder": label,
    }
