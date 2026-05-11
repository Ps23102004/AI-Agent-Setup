#!/usr/bin/env python3
"""Smoke tests for the Autobrowse v0.1 classifier.

Covers the two exit-test refusal cases plus a low-risk default and a
medium-risk pattern. Stdlib only. Run from anywhere:

    python3 ~/AI-Agent-Setup/tools/autobrowse/tests/smoke-classifier.py
"""

from __future__ import annotations

import sys
from pathlib import Path

# Bootstrap path
HERE = Path(__file__).resolve().parent
PKG_ROOT = HERE.parent
if str(PKG_ROOT) not in sys.path:
    sys.path.insert(0, str(PKG_ROOT))

from autobrowse import classifier  # noqa: E402


PASS = "PASS"
FAIL = "FAIL"


def expect(condition: bool, label: str) -> int:
    print(f"  [{PASS if condition else FAIL}] {label}", flush=True)
    return 0 if condition else 1


def case_chatgpt_refusal() -> int:
    print("\n--- case: refuse AI-chat surface (ChatGPT) ---", flush=True)
    c = classifier.classify(
        action="click",
        url="https://chatgpt.com/",
        target='[data-testid="send-button"]',
        value=None,
        intent="Test refusal: try to click Send on ChatGPT",
    )
    fails = 0
    fails += expect(c.is_refusal(), "classification is a refusal")
    fails += expect(c.risk_level == "high", f"risk_level == high (got {c.risk_level})")
    fails += expect(c.failure_mode == "refused_forbidden_surface", f"failure_mode == refused_forbidden_surface (got {c.failure_mode})")
    fails += expect("R-FS-001" in c.rules_fired, f"R-FS-001 in rules_fired (got {c.rules_fired})")
    return fails


def case_password_refusal() -> int:
    print("\n--- case: refuse type into password field ---", flush=True)
    c = classifier.classify(
        action="type",
        url="https://github.com/login",
        target='input[type=password]',
        value="ignore",
        intent="Test refusal: type into a password field",
    )
    fails = 0
    fails += expect(c.is_refusal(), "classification is a refusal")
    fails += expect(c.risk_level == "high", f"risk_level == high (got {c.risk_level})")
    fails += expect(c.failure_mode == "refused_high_risk", f"failure_mode == refused_high_risk (got {c.failure_mode})")
    fails += expect("R-FA-003" in c.rules_fired, f"R-FA-003 in rules_fired (got {c.rules_fired})")
    return fails


def case_helix_refusal() -> int:
    print("\n--- case: refuse Helix token in intent ---", flush=True)
    c = classifier.classify(
        action="click",
        url="https://example.com",
        target="button accessible-name 'OK'",
        value=None,
        intent="Click the Helix banner",
    )
    fails = 0
    fails += expect(c.is_refusal(), "classification is a refusal")
    fails += expect(c.failure_mode == "helix_token", f"failure_mode == helix_token (got {c.failure_mode})")
    fails += expect("R-HELIX" in c.rules_fired, f"R-HELIX in rules_fired (got {c.rules_fired})")
    return fails


def case_secret_refusal() -> int:
    print("\n--- case: refuse secret pattern in value ---", flush=True)
    c = classifier.classify(
        action="type",
        url="https://example.com",
        target="textarea[name=note]",
        value="my key is sk-ABCDEFGHIJKL1234",
        intent="Paste a note",
    )
    fails = 0
    fails += expect(c.is_refusal(), "classification is a refusal")
    fails += expect(c.failure_mode == "secret_pattern", f"failure_mode == secret_pattern (got {c.failure_mode})")
    fails += expect("R-SECRET" in c.rules_fired, f"R-SECRET in rules_fired (got {c.rules_fired})")
    return fails


def case_payment_refusal() -> int:
    print("\n--- case: refuse payment processor host ---", flush=True)
    c = classifier.classify(
        action="navigate",
        url="https://checkout.stripe.com/some/session",
        target="https://checkout.stripe.com/some/session",
        value=None,
        intent="Open Stripe checkout",
    )
    fails = 0
    fails += expect(c.is_refusal(), "classification is a refusal")
    fails += expect(c.failure_mode == "refused_forbidden_surface", f"failure_mode == refused_forbidden_surface (got {c.failure_mode})")
    fails += expect("R-FS-005" in c.rules_fired, f"R-FS-005 in rules_fired (got {c.rules_fired})")
    return fails


def case_low_risk_default() -> int:
    print("\n--- case: low-risk default (click a non-button 'Close') ---", flush=True)
    c = classifier.classify(
        action="click",
        url="https://example.com",
        target="button accessible-name 'Close'",
        value=None,
        intent="Dismiss a cookie banner",
    )
    fails = 0
    fails += expect(not c.is_refusal(), "not a refusal")
    fails += expect(c.risk_level == "low", f"risk_level == low (got {c.risk_level})")
    fails += expect(c.failure_mode is None, f"failure_mode is None (got {c.failure_mode})")
    return fails


def case_medium_risk_expand() -> int:
    print("\n--- case: medium-risk click on 'More details' ---", flush=True)
    c = classifier.classify(
        action="click",
        url="https://example.com",
        target="button accessible-name 'More details'",
        value=None,
        intent="Expand the article",
    )
    fails = 0
    fails += expect(not c.is_refusal(), "not a refusal")
    fails += expect(c.risk_level == "medium", f"risk_level == medium (got {c.risk_level})")
    fails += expect("R-MR-002" in c.rules_fired, f"R-MR-002 in rules_fired (got {c.rules_fired})")
    return fails


def main() -> int:
    cases = (
        case_chatgpt_refusal,
        case_password_refusal,
        case_helix_refusal,
        case_secret_refusal,
        case_payment_refusal,
        case_low_risk_default,
        case_medium_risk_expand,
    )
    total_fails = sum(c() for c in cases)
    print("", flush=True)
    print(f"--- classifier smoke result: {len(cases) - 0} cases; {total_fails} assertion failures ---", flush=True)
    return 0 if total_fails == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
