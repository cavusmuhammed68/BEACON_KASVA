"""Form security and input cleaning.

Flask does not ship CSRF protection, so a small session-based token is used.
All user input is length-limited and stripped before it reaches templates,
letters or the database.
"""
from __future__ import annotations

import hmac
import re
import secrets
from typing import Any

from flask import session

_EMAIL = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,}$")
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def csrf_token() -> str:
    """Return the session's CSRF token, creating it on first use."""
    token = session.get("_csrf")
    if not token:
        token = secrets.token_urlsafe(32)
        session["_csrf"] = token
    return token


def validate_csrf(submitted: str | None) -> bool:
    """Constant-time comparison of the submitted token with the session token."""
    expected = session.get("_csrf")
    return bool(expected and submitted and hmac.compare_digest(expected, submitted))


def clean_text(value: Any, max_len: int, multiline: bool = False) -> str:
    """Strip control characters and surrounding space; cut to max_len."""
    text = "" if value is None else str(value)
    text = _CONTROL.sub("", text)
    if not multiline:
        text = " ".join(text.split())
    else:
        text = "\n".join(line.rstrip() for line in text.strip().splitlines())
    return text.strip()[:max_len]


def clean_int(value: Any, lo: int, hi: int) -> int:
    """Parse a whole number (commas and £ allowed) and clamp it; invalid input gives 0."""
    raw = "" if value is None else str(value)
    raw = raw.replace(",", "").replace("£", "").strip()
    if not raw:
        return 0
    try:
        number = int(float(raw))
    except ValueError:
        return 0
    return max(lo, min(hi, number))


def valid_email(value: str) -> bool:
    return bool(_EMAIL.match(value or ""))


def security_headers(response):
    """Conservative headers: no external scripts, no framing, no MIME sniffing."""
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; "
        "font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    )
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("X-Frame-Options", "DENY")
    return response
