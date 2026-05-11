"""Webclaw subprocess bridge.

Invokes the existing Webclaw v0 CLI to produce the "before" artifact.
Stdlib only — communicates with Webclaw via subprocess + JSON on stdout.
"""

from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Optional


WEBCLAW_ROOT = Path.home() / "AI-Agent-Setup" / "tools" / "webclaw"
WEBCLAW_PY = WEBCLAW_ROOT / ".venv" / "bin" / "python"
WEBCLAW_CLI_MODULE = "webclaw.cli"


@dataclass
class WebclawResult:
    ok: bool
    failure_flag: str  # mirrors Webclaw's enum; "ok" on success
    text: str  # extracted readable text (may be empty if failure)
    artifact_path: Optional[str]  # absolute path to Webclaw run JSON, if persisted
    raw_artifact: Optional[dict]  # parsed artifact JSON
    error: Optional[str] = None


def available() -> bool:
    """Return True iff the Webclaw venv + CLI module are usable."""
    if not WEBCLAW_PY.exists() or not WEBCLAW_PY.is_file():
        return False
    try:
        proc = subprocess.run(
            [str(WEBCLAW_PY), "-m", WEBCLAW_CLI_MODULE, "version"],
            capture_output=True,
            text=True,
            timeout=10,
            cwd=str(WEBCLAW_ROOT),
        )
        return proc.returncode == 0
    except (subprocess.SubprocessError, OSError):
        return False


def read(url: str, run_id: Optional[str] = None, timeout: int = 30) -> WebclawResult:
    """Run `webclaw.cli read <url>` and parse the resulting artifact.

    Returns a WebclawResult with the failure flag, extracted text, and a path
    to the persisted run JSON (Webclaw writes a copy under its own runs/ dir).
    """
    if not available():
        return WebclawResult(
            ok=False,
            failure_flag="network",  # closest enum match for "tool unavailable"
            text="",
            artifact_path=None,
            raw_artifact=None,
            error="Webclaw CLI not available — check ~/AI-Agent-Setup/tools/webclaw/.venv/",
        )

    cmd = [str(WEBCLAW_PY), "-m", WEBCLAW_CLI_MODULE, "read", url]
    if run_id:
        cmd += ["--run-id", run_id]

    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, cwd=str(WEBCLAW_ROOT))
    except subprocess.TimeoutExpired:
        return WebclawResult(
            ok=False,
            failure_flag="timeout",
            text="",
            artifact_path=None,
            raw_artifact=None,
            error=f"Webclaw read timed out after {timeout}s",
        )
    except (subprocess.SubprocessError, OSError) as exc:
        return WebclawResult(
            ok=False,
            failure_flag="network",
            text="",
            artifact_path=None,
            raw_artifact=None,
            error=str(exc),
        )

    stdout = proc.stdout or ""
    artifact = _try_parse_json(stdout)

    if proc.returncode != 0 and not isinstance(artifact, dict):
        return WebclawResult(
            ok=False,
            failure_flag="network",
            text="",
            artifact_path=None,
            raw_artifact=None,
            error=f"Webclaw exited {proc.returncode}: {(proc.stderr or '').strip()[:200]}",
        )

    if not isinstance(artifact, dict):
        return WebclawResult(
            ok=False,
            failure_flag="unparseable",
            text="",
            artifact_path=None,
            raw_artifact=None,
            error="Could not parse Webclaw stdout as JSON",
        )

    flag = _extract_failure_flag(artifact)
    text = _extract_text(artifact)
    return WebclawResult(
        ok=(flag == "ok"),
        failure_flag=flag,
        text=text,
        artifact_path=_extract_artifact_path(artifact, stdout),
        raw_artifact=artifact,
        error=None if flag == "ok" else f"webclaw flag={flag}",
    )


def _try_parse_json(s: str) -> Optional[dict]:
    """Parse the JSON object from Webclaw stdout.

    Webclaw prints the artifact as pretty-JSON, then a trailing `# artifact
    saved → <path>` note. We slice from the first `{` to the matching `}` at
    the same indent level.
    """
    s = (s or "").strip()
    if not s:
        return None
    start = s.find("{")
    if start == -1:
        return None
    # Walk to find the matching closing brace at depth 0.
    depth = 0
    end = -1
    in_str = False
    escape = False
    for i, ch in enumerate(s[start:], start=start):
        if escape:
            escape = False
            continue
        if ch == "\\" and in_str:
            escape = True
            continue
        if ch == '"':
            in_str = not in_str
            continue
        if in_str:
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                end = i + 1
                break
    if end == -1:
        return None
    try:
        return json.loads(s[start:end])
    except (json.JSONDecodeError, ValueError):
        return None


def _extract_failure_flag(artifact: Optional[dict]) -> str:
    if not isinstance(artifact, dict):
        return "unparseable"
    fm = artifact.get("failure_mode")
    if isinstance(fm, dict):
        flag = fm.get("flag")
        return str(flag) if flag else "ok"
    if isinstance(fm, str):
        return fm
    # Fallback heuristics for other shapes
    flag = artifact.get("failure_flag") or artifact.get("flag")
    return str(flag) if flag else "ok"


def _extract_text(artifact: Optional[dict]) -> str:
    if not isinstance(artifact, dict):
        return ""
    extracted = artifact.get("extracted") or {}
    if isinstance(extracted, dict):
        text = extracted.get("text_markdown") or extracted.get("text")
        if text:
            return str(text)
    text = artifact.get("text")
    return str(text) if text else ""


def _extract_artifact_path(artifact: Optional[dict], full_stdout: str = "") -> Optional[str]:
    if isinstance(artifact, dict):
        p = artifact.get("artifact_path") or (artifact.get("trace") or {}).get("artifact_path")
        if p:
            return str(p)
    # Fallback: Webclaw prints `# artifact saved → <path>` after the JSON body.
    if full_stdout:
        for line in full_stdout.splitlines():
            line = line.strip()
            if line.startswith("# artifact saved"):
                idx = line.rfind("→")
                if idx == -1:
                    idx = line.rfind("->")
                if idx != -1:
                    return line[idx + 1 :].strip().lstrip("→").strip()
    return None
