"""Autobrowse Layer B v0.1 — single-action, human-gated web-action layer.

Stdlib only. No external deps. No install. See `../README.md` and Plan 18.
"""

__version__ = "0.1.0"
TRACE_SCHEMA_VERSION = "autobrowse-v0-trace.0"
PACKET_THRESHOLD_BYTES = 8192
ALLOWED_ACTIONS = ("click", "type", "select", "navigate", "screenshot")
APPROVAL_KEYWORDS = ("approve", "edit", "manual", "abort")
