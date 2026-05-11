"""Pre-flight URL safety checks (binding per Codex's gate)."""
from __future__ import annotations

import re
from urllib.parse import urlparse

HELIX_TOKENS = ("helix", "[sol]", "[f2p]", "[meta]")

# Council surfaces — Webclaw never targets these.
AI_CHAT_HOSTS = (
    "chat.openai.com",
    "chatgpt.com",
    "gemini.google.com",
    "grok.com",
    "x.com",  # x.com/i/grok lives under x.com
    "claude.ai",
)

# Quick secret regex — should never appear in a URL.
SECRET_PATTERNS = (
    re.compile(r"sk-[A-Za-z0-9]{20,}"),
    re.compile(r"xai-[A-Za-z0-9]{20,}"),
    re.compile(r"AIza[A-Za-z0-9_\-]{30,}"),
    re.compile(r"AKIA[0-9A-Z]{16}"),
)


class PreflightError(ValueError):
    """Raised when a URL fails pre-flight."""

    def __init__(self, reason: str, *, flag: str):
        super().__init__(reason)
        self.flag = flag


def check_url(url: str) -> None:
    """Halt on any pre-flight failure. No silent rejects."""
    if not url or not isinstance(url, str):
        raise PreflightError("empty URL", flag="network")

    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise PreflightError(f"unsupported scheme: {parsed.scheme}", flag="network")

    lowered = url.lower()
    for token in HELIX_TOKENS:
        if token in lowered:
            raise PreflightError(
                f"refused: URL contains Helix token {token!r}", flag="refused_robots"
            )

    host = (parsed.hostname or "").lower()
    for ai_host in AI_CHAT_HOSTS:
        if host == ai_host or host.endswith("." + ai_host):
            raise PreflightError(
                f"refused: URL targets a council surface ({host})",
                flag="refused_robots",
            )

    for pat in SECRET_PATTERNS:
        if pat.search(url):
            raise PreflightError(
                "refused: URL contains a secret-shaped substring",
                flag="refused_robots",
            )
