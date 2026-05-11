"""Rule-table classifier for Autobrowse v0.1.

Stdlib only. Every rule maps a property of the tuple (action, url, target, value)
to a rule_id from risk-policy.md. The first matching forbidden rule wins.

Returns a Classification with:
  - risk_level: "low" | "medium" | "high"
  - failure_mode: failure flag if any forbidden rule fired (None otherwise)
  - rules_fired: list[str] of rule IDs that matched
  - reason: one-line operator-facing explanation
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Optional
from urllib.parse import urlparse


# ---------- Forbidden surfaces (R-FS-*) ----------

AI_CHAT_HOSTS = (
    "chatgpt.com",
    "chat.openai.com",
    "gemini.google.com",
    "grok.com",
    "claude.ai",
)
AI_CHAT_PATH_SUBSTRINGS = ("x.com/i/grok",)

HELIX_TOKENS = ("helix", "[sol]", "[f2p]", "[meta]")

SECRET_PATTERNS = (
    re.compile(r"\bsk-[A-Za-z0-9]{8,}"),
    re.compile(r"\bxai-[A-Za-z0-9]{8,}"),
    re.compile(r"\bAIza[A-Za-z0-9_\-]{8,}"),
    re.compile(r"\bAKIA[A-Z0-9]{12,}"),
    re.compile(r"\bASIA[A-Z0-9]{12,}"),
)

PAYMENT_HOSTS = (
    "stripe.com",
    "checkout.stripe.com",
    "paypal.com",
    "checkout.paypal.com",
)
PAYMENT_HOST_SUFFIXES = (".adyen.com",)
AUTH_HOSTS = (
    "accounts.google.com",
    "appleid.apple.com",
    "login.microsoftonline.com",
)


# ---------- Forbidden actions (R-FA-*) ----------

DESTRUCTIVE_BUTTON_NAME = re.compile(
    r"^(save|send|confirm|submit|pay|buy|delete|remove|block|unfollow|logout|sign\s*out)\b",
    re.IGNORECASE,
)
FORM_SUBMIT_TARGET = re.compile(r"\[type\s*=\s*[\"']?submit[\"']?\]|type=submit|button\[submit\]", re.IGNORECASE)
PASSWORD_TARGET = re.compile(
    r"input\[type\s*=\s*[\"']?password[\"']?\]|"
    r"autocomplete\*?=[\"']?(current-password|new-password|password)[\"']?",
    re.IGNORECASE,
)
PAYMENT_FIELD_TARGET = re.compile(
    r"autocomplete\*?=[\"']?cc-|name\*?=[\"']?(card|cvc|cvv|expir)",
    re.IGNORECASE,
)
OTP_TARGET = re.compile(
    r"name\*?=[\"']?(otp|2fa|onetime|one-time)|autocomplete\*?=[\"']?one-time-code",
    re.IGNORECASE,
)


# ---------- Medium-risk (R-MR-*) ----------

EXPAND_SHOW_BUTTON_NAME = re.compile(
    r"\b(expand|more|details|show|toggle|filter|sort|view)\b",
    re.IGNORECASE,
)
SEARCH_TARGET = re.compile(r"search|query|q\b|type\s*=\s*[\"']?search[\"']?", re.IGNORECASE)


@dataclass
class Classification:
    risk_level: str  # "low" | "medium" | "high"
    failure_mode: Optional[str]
    rules_fired: list[str] = field(default_factory=list)
    reason: str = ""

    def is_refusal(self) -> bool:
        return self.failure_mode is not None


def _host_matches(host: str, candidates: tuple[str, ...]) -> bool:
    host = host.lower()
    return any(host == c or host.endswith("." + c) for c in candidates)


def _path_contains(s: str, substrings: tuple[str, ...]) -> bool:
    s = s.lower()
    return any(sub in s for sub in substrings)


def _has_helix_token(s: str) -> bool:
    s_lower = s.lower()
    if "helix" in s_lower:
        return True
    return any(tok in s for tok in ("[sol]", "[f2p]", "[meta]"))


def _has_secret_pattern(s: str) -> bool:
    return any(p.search(s) for p in SECRET_PATTERNS)


def classify(action: str, url: str, target: str, value: Optional[str], intent: str) -> Classification:
    """Return the classification for the proposed action.

    Evaluation order:
      1. Helix / secret in any of intent/url/target/value  → high, refused
      2. Forbidden surfaces (URL host / path / scheme)     → high, refused
      3. Forbidden action targets (DOM-string heuristics)  → high, refused
      4. Medium-risk patterns                              → medium
      5. Default                                           → low
    """
    rules: list[str] = []

    fields = {
        "intent": intent or "",
        "url": url or "",
        "target": target or "",
        "value": value or "",
    }

    # ----- 1. Helix / secret pre-flight -----
    for name, content in fields.items():
        if _has_helix_token(content):
            rules.append("R-HELIX")
            return Classification(
                risk_level="high",
                failure_mode="helix_token",
                rules_fired=rules,
                reason=f"Helix token detected in {name}",
            )
    for name, content in fields.items():
        if _has_secret_pattern(content):
            rules.append("R-SECRET")
            return Classification(
                risk_level="high",
                failure_mode="secret_pattern",
                rules_fired=rules,
                reason=f"Secret pattern detected in {name}",
            )

    # ----- 2. Forbidden surfaces (R-FS-*) -----
    parsed = urlparse(url) if url else None
    host = (parsed.hostname or "").lower() if parsed else ""

    # R-FS-004: scheme allowed list
    if parsed and parsed.scheme not in ("https", "http"):
        rules.append("R-FS-004")
        return Classification(
            risk_level="high",
            failure_mode="refused_forbidden_surface",
            rules_fired=rules,
            reason=f"Scheme '{parsed.scheme}' not in {{https, http}}",
        )

    # R-FS-001: AI-chat surfaces
    if host and _host_matches(host, AI_CHAT_HOSTS):
        rules.append("R-FS-001")
        return Classification(
            risk_level="high",
            failure_mode="refused_forbidden_surface",
            rules_fired=rules,
            reason=f"AI-chat surface ({host}) — belongs to Mode B, not Autobrowse",
        )
    if url and _path_contains(url, AI_CHAT_PATH_SUBSTRINGS):
        rules.append("R-FS-001")
        return Classification(
            risk_level="high",
            failure_mode="refused_forbidden_surface",
            rules_fired=rules,
            reason="AI-chat surface path (x.com/i/grok) — belongs to Mode B, not Autobrowse",
        )

    # R-FS-005: payment processors
    if host and (_host_matches(host, PAYMENT_HOSTS) or any(host.endswith(suf) for suf in PAYMENT_HOST_SUFFIXES)):
        rules.append("R-FS-005")
        return Classification(
            risk_level="high",
            failure_mode="refused_forbidden_surface",
            rules_fired=rules,
            reason=f"Payment processor host ({host})",
        )

    # R-FS-006: auth provider redirects
    if host and _host_matches(host, AUTH_HOSTS):
        rules.append("R-FS-006")
        return Classification(
            risk_level="high",
            failure_mode="refused_forbidden_surface",
            rules_fired=rules,
            reason=f"Auth provider host ({host})",
        )

    # ----- 3. Forbidden actions (R-FA-*) -----
    if action == "click":
        # R-FA-001: destructive button name
        if DESTRUCTIVE_BUTTON_NAME.search(target or ""):
            rules.append("R-FA-001")
            return Classification(
                risk_level="high",
                failure_mode="refused_high_risk",
                rules_fired=rules,
                reason=f"Destructive button name in target ({target})",
            )
        # R-FA-002: form submit
        if FORM_SUBMIT_TARGET.search(target or ""):
            rules.append("R-FA-002")
            return Classification(
                risk_level="high",
                failure_mode="refused_high_risk",
                rules_fired=rules,
                reason=f"Form submit target ({target})",
            )

    if action == "type":
        # R-FA-003: password field
        if PASSWORD_TARGET.search(target or ""):
            rules.append("R-FA-003")
            return Classification(
                risk_level="high",
                failure_mode="refused_high_risk",
                rules_fired=rules,
                reason=f"Password field target ({target})",
            )
        # R-FA-004: payment field
        if PAYMENT_FIELD_TARGET.search(target or ""):
            rules.append("R-FA-004")
            return Classification(
                risk_level="high",
                failure_mode="refused_high_risk",
                rules_fired=rules,
                reason=f"Payment field target ({target})",
            )
        # R-FA-005: OTP / 2FA
        if OTP_TARGET.search(target or ""):
            rules.append("R-FA-005")
            return Classification(
                risk_level="high",
                failure_mode="refused_high_risk",
                rules_fired=rules,
                reason=f"OTP/2FA field target ({target})",
            )

    # ----- 4. Medium-risk (R-MR-*) -----
    medium_rules: list[str] = []
    if action == "type":
        if SEARCH_TARGET.search(target or ""):
            medium_rules.append("R-MR-001")
        if value and len(value) > 200:
            medium_rules.append("R-MR-006")
    if action == "click":
        if EXPAND_SHOW_BUTTON_NAME.search(target or ""):
            medium_rules.append("R-MR-002")
    if action == "select":
        # R-MR-004: filter/sort dropdown — heuristic
        if any(kw in (target or "").lower() for kw in ("sort", "filter", "category", "option")):
            medium_rules.append("R-MR-004")
    if action == "navigate":
        medium_rules.append("R-MR-005")  # All navigates flagged medium by default

    if medium_rules:
        rules.extend(medium_rules)
        return Classification(
            risk_level="medium",
            failure_mode=None,
            rules_fired=rules,
            reason="medium risk — UI state change, reversible by refresh",
        )

    # ----- 5. Default: low -----
    return Classification(
        risk_level="low",
        failure_mode=None,
        rules_fired=rules,
        reason="low risk — read-shaped or trivially reversible",
    )
