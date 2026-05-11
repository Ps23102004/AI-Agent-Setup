"""Webclaw CLI (v0).

Three subcommands:
  webclaw read    URL
  webclaw search  QUERY     (manual-only in v0)
  webclaw summarize URL --focus 'topic'

Every artifact is printed as JSON on stdout and appended to runs/<ISO>--<slug>.json
(gitignored).
"""
from __future__ import annotations

import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import typer

from webclaw import __version__
from webclaw.artifact import Artifact
from webclaw.http_fetch import fetch as http_fetch
from webclaw.preflight import PreflightError
from webclaw.search import search as do_search
from webclaw.summarize import summarize as do_summarize

app = typer.Typer(
    add_completion=False,
    help="Webclaw — read-only web evidence layer (v0).",
)

RUNS_DIR = Path(__file__).resolve().parent.parent / "runs"


def _slugify(s: str, maxlen: int = 40) -> str:
    s = re.sub(r"[^A-Za-z0-9]+", "-", s).strip("-").lower()
    return s[:maxlen] or "untitled"


def _save(art: Artifact, label: str) -> Path:
    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    path = RUNS_DIR / f"{ts}--{_slugify(label)}.json"
    path.write_text(art.to_json() + "\n", encoding="utf-8")
    return path


def _emit(art: Artifact, label: str) -> None:
    typer.echo(art.to_json())
    saved = _save(art, label)
    typer.echo(f"\n# artifact saved → {saved}", err=True)


@app.command()
def read(
    url: str = typer.Argument(..., help="URL to fetch (http or https)"),
    run_id: str = typer.Option("ad-hoc", "--run-id", help="Council run id, if invoked from a run"),
) -> None:
    """Fetch one URL and emit a Webclaw artifact (JSON)."""
    art = http_fetch(url, run_id=run_id)
    _emit(art, label=url)
    if art.failure_mode.flag.value != "ok":
        raise typer.Exit(code=2)


@app.command()
def search(
    query: str = typer.Argument(..., help="Search query (manual-only in v0)"),
    run_id: str = typer.Option("ad-hoc", "--run-id"),
) -> None:
    """Emit a manual-required search artifact.

    v0 has no API access; this surfaces the manual-fallback path that
    /shared-council-room already uses (dispatch to Gemini Deep Research and
    paste URLs back).
    """
    art = do_search(query, run_id=run_id)
    _emit(art, label=query)
    raise typer.Exit(code=2)  # manual_required is never OK


@app.command()
def summarize(
    url: str = typer.Argument(..., help="URL to fetch and section-rank"),
    focus: str = typer.Option(..., "--focus", help="Focus keywords (free text)"),
    run_id: str = typer.Option("ad-hoc", "--run-id"),
) -> None:
    """Fetch URL, return sections most strongly matching --focus."""
    art = do_summarize(url, focus=focus, run_id=run_id)
    _emit(art, label=f"{url}--{focus}")
    if art.failure_mode.flag.value != "ok":
        raise typer.Exit(code=2)


@app.command()
def version() -> None:
    """Print Webclaw version."""
    typer.echo(__version__)


def main() -> None:
    app()


if __name__ == "__main__":
    main()
