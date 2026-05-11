"""HTML → markdown extraction + citation builder."""
from __future__ import annotations

import re
from typing import Optional
from urllib.parse import urljoin, urlparse

from lxml import html as lxml_html
from markdownify import markdownify
from readability import Document

from webclaw.artifact import Citation, Extracted, Section, utcnow_iso

EXCERPT_MAX_WORDS = 200


def _normalize_md(md: str) -> str:
    # Collapse 3+ blank lines and trailing whitespace.
    md = re.sub(r"\n{3,}", "\n\n", md)
    return md.strip()


def _word_count(text: str) -> int:
    return len(re.findall(r"\b\w+\b", text))


def _excerpt(text: str, max_words: int = EXCERPT_MAX_WORDS) -> str:
    words = re.findall(r"\S+", text)
    if len(words) <= max_words:
        return text.strip()
    return " ".join(words[:max_words]).strip() + "…"


def extract(html: str, base_url: str) -> tuple[Extracted, Citation]:
    """Parse HTML; return (Extracted, Citation).

    Citation excerpt is verbatim text from the body, ≤200 words.
    """
    doc = Document(html)
    title = (doc.short_title() or "").strip() or None
    summary_html = doc.summary(html_partial=True)
    md = _normalize_md(markdownify(summary_html, heading_style="ATX"))

    # Section parse from headings inside the readability summary.
    sections: list[Section] = []
    tree = lxml_html.fromstring(summary_html or "<div/>")
    current_heading: Optional[str] = None
    buffer: list[str] = []
    for el in tree.iter():
        tag = el.tag if isinstance(el.tag, str) else None
        if tag in ("h1", "h2", "h3"):
            if buffer:
                body = "\n".join(b for b in buffer if b.strip())
                if body:
                    sections.append(Section(heading=current_heading, body=body.strip()))
                buffer.clear()
            current_heading = (el.text_content() or "").strip() or None
        elif tag in ("p", "li"):
            text = (el.text_content() or "").strip()
            if text:
                buffer.append(text)
    if buffer:
        body = "\n".join(b for b in buffer if b.strip())
        if body:
            sections.append(Section(heading=current_heading, body=body.strip()))

    # Links inside the summary (recorded, NEVER followed).
    links: list[str] = []
    seen: set[str] = set()
    for a in tree.iter("a"):
        href = a.get("href")
        if not href:
            continue
        abs_href = urljoin(base_url, href)
        if abs_href in seen:
            continue
        seen.add(abs_href)
        links.append(abs_href)

    plain_text = re.sub(r"\s+", " ", " ".join(s.body for s in sections)).strip()
    word_count = _word_count(plain_text or md)

    extracted = Extracted(
        text_markdown=md,
        word_count=word_count,
        sections=sections,
        links_found=links[:200],  # cap, never followed
    )

    publisher = urlparse(base_url).netloc or None
    citation = Citation(
        source_url=base_url,
        fetched_at=utcnow_iso(),
        publisher=publisher,
        title=title,
        excerpt=_excerpt(plain_text or md),
    )

    return extracted, citation
