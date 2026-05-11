"""Heading-aware markdown chunker for Obsidian notes.

Targets 800-1200 chars per chunk. Code blocks stay whole. YAML frontmatter is stripped
into a metadata dict and not embedded. High-entropy substrings that look like secrets
cause the chunk to be dropped.
"""
from __future__ import annotations

import math
import re
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

YAML_FENCE = re.compile(r"^---\s*\n(.*?)\n---\s*\n", re.DOTALL)
HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*$")
PARAGRAPH_SPLIT = re.compile(r"\n\s*\n")
HIGH_ENTROPY = re.compile(r"[A-Za-z0-9_\-+/=]{40,}")

TARGET_MIN = 800
TARGET_MAX = 1200


@dataclass
class Chunk:
    text: str
    heading_trail: str
    chunk_index: int
    title: str


def strip_frontmatter(content: str) -> tuple[dict, str]:
    """Return (metadata, body) after stripping YAML frontmatter.

    Only flat `key: value` lines are parsed. Lists / nested maps are ignored.
    """
    m = YAML_FENCE.match(content)
    if not m:
        return {}, content
    meta: dict[str, str] = {}
    for line in m.group(1).splitlines():
        line = line.strip()
        if not line or line.startswith("#") or ":" not in line:
            continue
        k, _, v = line.partition(":")
        meta[k.strip()] = v.strip().strip("\"'")
    return meta, content[m.end():]


def _entropy(s: str) -> float:
    if not s:
        return 0.0
    counts = Counter(s)
    n = len(s)
    return -sum((c / n) * math.log2(c / n) for c in counts.values())


def looks_like_secret(text: str) -> bool:
    """High-entropy heuristic for stray API keys / tokens. Conservative; false positives are fine."""
    for m in HIGH_ENTROPY.findall(text):
        if _entropy(m) > 4.5:
            return True
    return False


def _split_into_code_and_text(section_text: str) -> list[tuple[str, str]]:
    """Split a section's text into ('code', block) and ('text', block) parts, preserving fences."""
    blocks: list[tuple[str, str]] = []
    buf: list[str] = []
    in_code = False
    kind = "text"

    def flush(current_kind: str):
        if buf:
            blocks.append((current_kind, "\n".join(buf)))
            buf.clear()

    for line in section_text.splitlines():
        if line.lstrip().startswith("```"):
            if in_code:
                buf.append(line)
                flush("code")
                in_code = False
                kind = "text"
            else:
                flush(kind)
                buf.append(line)
                in_code = True
                kind = "code"
        else:
            buf.append(line)
    flush(kind)
    return blocks


def _build_sections(body: str) -> list[tuple[str, str]]:
    """Walk the body, return [(heading_trail, content)] sections.

    Headings are stripped from content but kept as the trail (e.g. "Phase 3 / Risk checklist").
    Code fences are tracked so headings inside code blocks are NOT treated as headings.
    """
    sections: list[tuple[str, str]] = []
    trail: list[str] = []
    buf: list[str] = []
    current_trail = ""
    in_code = False

    def flush():
        if buf:
            text = "\n".join(buf).strip()
            if text:
                sections.append((current_trail, text))
            buf.clear()

    for line in body.splitlines():
        if line.lstrip().startswith("```"):
            in_code = not in_code
            buf.append(line)
            continue
        if not in_code:
            h = HEADING.match(line)
            if h:
                flush()
                level = len(h.group(1))
                heading_text = h.group(2).strip()
                trail = trail[: level - 1] + [heading_text]
                current_trail = " / ".join(trail)
                continue
        buf.append(line)
    flush()
    return sections


def _pack(parts: list[str]) -> list[str]:
    """Greedy pack text parts into chunks of ~TARGET_MIN..TARGET_MAX chars."""
    chunks: list[str] = []
    current: list[str] = []
    size = 0
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if size + len(p) > TARGET_MAX and size >= TARGET_MIN:
            chunks.append("\n\n".join(current).strip())
            current = []
            size = 0
        current.append(p)
        size += len(p) + 2
    if current:
        chunks.append("\n\n".join(current).strip())
    return [c for c in chunks if c]


def chunk_markdown(content: str, title: str) -> list[Chunk]:
    """Produce chunks from raw markdown content. Code blocks are never split."""
    _, body = strip_frontmatter(content)
    sections = _build_sections(body)

    chunks: list[Chunk] = []
    for trail, text in sections:
        if len(text) <= TARGET_MAX:
            chunks.append(
                Chunk(text=text, heading_trail=trail, chunk_index=len(chunks), title=title)
            )
            continue

        # Section is large: split into code / text parts and pack the text parts.
        text_buffer: list[str] = []
        for kind, block in _split_into_code_and_text(text):
            if kind == "code":
                if text_buffer:
                    for packed in _pack(PARAGRAPH_SPLIT.split("\n\n".join(text_buffer))):
                        chunks.append(
                            Chunk(text=packed, heading_trail=trail, chunk_index=len(chunks), title=title)
                        )
                    text_buffer = []
                chunks.append(
                    Chunk(text=block.strip(), heading_trail=trail, chunk_index=len(chunks), title=title)
                )
            else:
                text_buffer.append(block)
        if text_buffer:
            for packed in _pack(PARAGRAPH_SPLIT.split("\n\n".join(text_buffer))):
                chunks.append(
                    Chunk(text=packed, heading_trail=trail, chunk_index=len(chunks), title=title)
                )

    return [c for c in chunks if not looks_like_secret(c.text)]


def chunk_file(path: Path) -> list[Chunk]:
    content = path.read_text(encoding="utf-8", errors="replace")
    return chunk_markdown(content, path.stem)
