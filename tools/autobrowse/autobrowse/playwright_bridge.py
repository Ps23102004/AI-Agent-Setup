"""Playwright MCP bridge — DOCUMENTED ADAPTER STUB for v0.1.

Why this is a stub (verbatim from Plan 18 § Risks and the user's v0.1 brief):
    Playwright MCP tools live inside Claude Code's runtime, not in a Python
    process. There is no clean way for this module to call them directly.
    Per the v0.1 brief: "If Playwright MCP cannot be called cleanly from
    Python, do NOT hack around it. Instead: implement classifier + trace +
    Webclaw bridge fully; implement playwright_bridge as documented adapter
    /stub; clearly print that actual action execution must be routed through
    Claude Code Playwright MCP for v0.1 exit test."

This module therefore:
  1. Validates the proposed action tuple.
  2. Builds the exact MCP tool name + argument shape the caller (Claude Code)
     would invoke.
  3. Returns a `PlaywrightPlan` object so the CLI can print it.
  4. Does NOT make any browser call.

When v0.2 lands, this module can be swapped for a real adapter (e.g. a small
HTTP daemon or a Playwright-Python install). The CLI contract stays identical.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional


PLAYWRIGHT_TOOL_BY_ACTION = {
    "click": "mcp__playwright__browser_click",
    "type": "mcp__playwright__browser_type",
    "select": "mcp__playwright__browser_select_option",
    "navigate": "mcp__playwright__browser_navigate",
    "screenshot": "mcp__playwright__browser_take_screenshot",
}


@dataclass
class PlaywrightPlan:
    """The action plan the caller (Claude Code) is expected to execute via MCP."""
    tool: str  # e.g. "mcp__playwright__browser_click"
    arguments: dict  # the args dict the caller would pass to the MCP tool
    pre_steps: list[str]  # human-readable pre-execute checks
    post_steps: list[str]  # human-readable post-execute checks
    notes: str  # one-line safety note

    def to_text(self) -> str:
        lines = [
            f"  Tool:      {self.tool}",
            f"  Arguments: {self.arguments}",
            "  Pre-steps:",
            *[f"    - {s}" for s in self.pre_steps],
            "  Post-steps:",
            *[f"    - {s}" for s in self.post_steps],
            f"  Notes:     {self.notes}",
        ]
        return "\n".join(lines)


def build_plan(action: str, url: str, target: str, value: Optional[str]) -> PlaywrightPlan:
    if action not in PLAYWRIGHT_TOOL_BY_ACTION:
        raise ValueError(f"Unknown action: {action}")

    tool = PLAYWRIGHT_TOOL_BY_ACTION[action]

    if action == "click":
        args = {"target": target, "element": f"approved click target: {target}"}
        pre = [
            "browser_snapshot to verify target still resolves",
            "verify target is NOT inside a <form> submit context",
        ]
        post = [
            "browser_snapshot within 5s (or hard cap 30s)",
            "compare evidence.before_text_first_400 vs after_text_first_400",
        ]
        notes = "Single click; no modifiers; no right-button; no double-click."

    elif action == "type":
        args = {
            "target": target,
            "text": value or "",
            "element": f"approved type target: {target}",
            "submit": False,  # NEVER submit
        }
        pre = [
            "browser_snapshot to verify target still resolves",
            "verify target is NOT a password / payment / OTP field",
        ]
        post = [
            "browser_snapshot to verify the typed text actually landed in the input",
            "if staging mismatch detected, mark failure_mode=staging_failed",
        ]
        notes = "submit:false is binding. Never emit Enter on a form."

    elif action == "select":
        args = {"target": target, "values": [value or ""]}
        pre = ["browser_snapshot to verify the <select> still resolves"]
        post = ["browser_snapshot to verify the option is now selected"]
        notes = "Exactly one option per invocation."

    elif action == "navigate":
        args = {"url": url}
        pre = ["browser_tabs list to ensure no contention with Mode B"]
        post = ["browser_snapshot to confirm the new URL loaded"]
        notes = "Headed Chromium only. Never headless."

    elif action == "screenshot":
        args = {"type": "png", "fullPage": False}
        if target and target not in ("viewport", "fullPage"):
            args["target"] = target
            args["element"] = f"approved screenshot target: {target}"
        if target == "fullPage":
            args["fullPage"] = True
        pre = ["browser_snapshot to ensure no credential fields are on screen"]
        post = ["save the png path into evidence; redact if sensitive context"]
        notes = "Refuse fullPage if pre-snapshot detected credential entry."

    else:  # pragma: no cover
        raise ValueError(f"Unhandled action: {action}")

    return PlaywrightPlan(
        tool=tool,
        arguments=args,
        pre_steps=pre,
        post_steps=post,
        notes=notes,
    )


def hand_off_notice(plan: PlaywrightPlan, trace_path: str) -> str:
    """The exact text the CLI prints when execution is approved.

    Tells the human (or Claude Code) what to invoke next, since v0.1 cannot
    call MCP from Python.
    """
    return (
        "\n"
        "=== AUTOBROWSE v0.1 — EXECUTION HAND-OFF ===\n"
        "The action was approved. Autobrowse v0.1 does not call Playwright MCP\n"
        "directly from Python. To execute, the operator (or Claude Code running\n"
        "this CLI) must invoke the following MCP tool exactly once:\n"
        "\n"
        f"{plan.to_text()}\n"
        "\n"
        "After execution:\n"
        "  1. Re-run this CLI with `--record-result` (v0.2 feature) OR\n"
        "  2. Manually append `executed: true`, the after-snapshot path, and\n"
        "     `failure_mode` to the trace at:\n"
        f"     {trace_path}\n"
        "\n"
        "Autobrowse v0.1 STOPS here. No chaining. No second action.\n"
        "============================================\n"
    )
