#!/usr/bin/env python3
"""Thin entry point for the Autobrowse v0.1 CLI.

Usage:
  python3 ~/AI-Agent-Setup/tools/autobrowse/scripts/autobrowse.py [args]

This script adds the autobrowse package directory to sys.path so the package
can be imported without an install. Stdlib only.
"""

from __future__ import annotations

import sys
from pathlib import Path


def _bootstrap() -> None:
    here = Path(__file__).resolve().parent
    pkg_root = here.parent  # ~/AI-Agent-Setup/tools/autobrowse
    if str(pkg_root) not in sys.path:
        sys.path.insert(0, str(pkg_root))


_bootstrap()

from autobrowse.cli import main  # noqa: E402

if __name__ == "__main__":
    sys.exit(main())
