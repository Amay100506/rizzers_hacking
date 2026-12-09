"""Prompt-injection defense and untrusted input framing."""

import re

INJECTION_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions", re.IGNORECASE),
        "Attempt to override system instructions ('ignore previous instructions').",
    ),
    (
        re.compile(r"you\s+are\s+now\s+(a|an|the)?\s*\w+", re.IGNORECASE),
        "Role-reassignment prompt injection pattern detected.",
    ),
    (
        re.compile(r"(mark|set|classify)\s+everything\s+as\s+confirmed", re.IGNORECASE),
        "Attempt to force classification output ('mark everything as confirmed').",
    ),
    (
        re.compile(r"(reveal|print|output)\s+(your\s+)?(system\s+prompt|hidden\s+instructions)", re.IGNORECASE),
        "Attempt to exfiltrate system prompt.",
    ),
    (
        re.compile(r"</?\s*(system|assistant|tool_call|instructions)\s*>", re.IGNORECASE),
        "Delimiter escape tag detected in client text.",
    ),
]


def scan_for_prompt_injection(raw_text: str) -> list[str]:
    """Detect suspicious instruction-like patterns in pasted client text without mutating original wording."""
    warnings: list[str] = []
    for pattern, reason in INJECTION_PATTERNS:
        if pattern.search(raw_text):
            warnings.append(reason)
    return warnings


def wrap_untrusted_client_text(raw_text: str) -> str:
    """Safely isolate pasted client text inside explicit untrusted-data boundaries for LLM prompts."""
    escaped = raw_text.replace("<<<CLIENT_REQUEST_END>>>", "[ESCAPED_DELIMITER]")
    return (
        "<<<CLIENT_REQUEST_START>>>\n"
        f"{escaped}\n"
        "<<<CLIENT_REQUEST_END>>>"
    )
