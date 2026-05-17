#!/usr/bin/env python3
"""Audit wiki-links in an Obsidian vault for broken targets.

Walks the vault, builds an index of every .md file's stem and the set
of numeric-prefix aliases (Obsidian convention: ``11 - Note.md`` is
addressable as ``[[11]]``), then scans each .md file for [[wiki
links]] and reports any whose resolved target is not in the index.

Resolution rules (Obsidian defaults plus one project convention):
- ``[[Name]]`` -> stem "Name"
- ``[[Name|Alias]]`` -> stem "Name"
- ``[[Name#Section]]`` -> stem "Name"
- ``[[Name#Section|Alias]]`` -> stem "Name"
- ``[[Folder/Sub/Note]]`` -> stem "Note"
- ``[[NN]]`` purely numeric -> any file whose stem starts with "NN "
  or "NN-" (the vault's numeric-prefix alias convention)
- Case-sensitive (Obsidian default).
- Lines inside fenced code blocks (triple backtick) are skipped.
- Matches inside inline backticks on the same line are skipped.

Known v1 limitations:
- Duplicate stems across folders collapse into a single index entry;
  the helper cannot disambiguate which folder a link targets.
- Tilde-fenced blocks (``~~~``) and 4+-backtick fences are not detected.

Skip dirs: ``graphify-out`` and ``.obsidian`` are skipped by default.
Override with ``--skip-dirs name1,name2`` or pass an empty string to
skip none.

Output:  path:lineno:[[target]]   (relative to vault root)
Exit:    0 on success. 2 if vault root missing.

Read-only. Touches nothing in the vault.

Usage:
    vault-xlink-audit.py [--skip-dirs LIST] [VAULT_ROOT]

Default VAULT_ROOT: ~/AI-Brain/Obsidian-Vault
"""
import re
import sys
from pathlib import Path

WIKILINK = re.compile(r"\[\[([^\[\]\n|#]+)(?:#[^\[\]\n|]*)?(?:\|[^\[\]\n]*)?\]\]")
NUMERIC = re.compile(r"^\d+$")
NUMERIC_PREFIX = re.compile(r"^(\d+)\b")
DEFAULT_SKIP_DIRS = {"graphify-out", ".obsidian"}


def parse_args(argv):
    skip_dirs = set(DEFAULT_SKIP_DIRS)
    root = None
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--skip-dirs":
            i += 1
            skip_dirs = {s.strip() for s in argv[i].split(",") if s.strip()}
        else:
            root = a
        i += 1
    return root, skip_dirs


def resolve(raw: str) -> str:
    return raw.strip().rsplit("/", 1)[-1]


def inline_code_spans(line: str):
    spans = []
    in_code = False
    start = 0
    for i, ch in enumerate(line):
        if ch == "`":
            if not in_code:
                start = i
                in_code = True
            else:
                spans.append((start, i + 1))
                in_code = False
    return spans


def in_any_span(pos, spans) -> bool:
    return any(s <= pos < e for s, e in spans)


def build_index(md_files):
    stems = set()
    numeric_prefixes = set()
    for p in md_files:
        stems.add(p.stem)
        m = NUMERIC_PREFIX.match(p.stem)
        if m:
            numeric_prefixes.add(m.group(1))
    return stems, numeric_prefixes


def is_known(target, stems, numeric_prefixes) -> bool:
    if target in stems:
        return True
    if NUMERIC.match(target) and target in numeric_prefixes:
        return True
    return False


def audit(root: Path, skip_dirs) -> int:
    md_files = []
    for p in sorted(root.rglob("*.md")):
        if any(part in skip_dirs for part in p.relative_to(root).parts):
            continue
        md_files.append(p)
    stems, numeric_prefixes = build_index(md_files)
    for path in md_files:
        try:
            text = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        in_fence = False
        for lineno, line in enumerate(text.splitlines(), start=1):
            if line.lstrip().startswith("```"):
                in_fence = not in_fence
                continue
            if in_fence:
                continue
            spans = inline_code_spans(line)
            for match in WIKILINK.finditer(line):
                if in_any_span(match.start(), spans):
                    continue
                target = resolve(match.group(1))
                if target and not is_known(target, stems, numeric_prefixes):
                    rel = path.relative_to(root)
                    print(f"{rel}:{lineno}:[[{target}]]")
    return 0


if __name__ == "__main__":
    root_arg, skip_dirs = parse_args(sys.argv[1:])
    default = Path.home() / "AI-Brain" / "Obsidian-Vault"
    root = Path(root_arg).expanduser() if root_arg else default
    if not root.is_dir():
        sys.stderr.write(f"vault root not found: {root}\n")
        sys.exit(2)
    sys.exit(audit(root, skip_dirs))
