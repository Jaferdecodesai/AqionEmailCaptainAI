"""IMAP folder listing and Drafts detection."""

from __future__ import annotations

import re
from typing import Iterable

from emailcaptain_mcp.constants import GMAIL_DRAFTS_FOLDER, HOSTINGER_DRAFTS_FALLBACKS

_LIST_RE = re.compile(
    r"""^\((?P<flags>[^)]*)\)\s+(?P<delim>"[^"]*"|NIL)\s+(?P<name>.+)$"""
)


def parse_list_line(line: str | bytes) -> tuple[set[str], str] | None:
    """Parse one IMAP LIST response line into (flags, folder name)."""
    text = line.decode("utf-8", errors="replace") if isinstance(line, bytes) else line
    text = text.strip()
    if text.upper().startswith("* LIST "):
        text = text[7:].strip()
    match = _LIST_RE.match(text)
    if not match:
        return None
    flags = {flag.strip() for flag in match.group("flags").split() if flag.strip()}
    name = match.group("name").strip()
    if name.startswith('"') and name.endswith('"'):
        name = name[1:-1].replace(r"\"", '"').replace(r"\\", "\\")
    return flags, name


def parse_list_response(lines: Iterable[str | bytes | None]) -> list[tuple[set[str], str]]:
    parsed: list[tuple[set[str], str]] = []
    for line in lines:
        if not line:
            continue
        item = parse_list_line(line)
        if item:
            parsed.append(item)
    return parsed


def detect_drafts_folder(
    list_lines: Iterable[str | bytes | None],
    *,
    provider: str,
) -> str:
    """Pick the native Drafts folder for Gmail, Hostinger, or generic IMAP."""
    folders = parse_list_response(list_lines)
    names = [name for _, name in folders]

    for flags, name in folders:
        if any(flag.lower() == r"\drafts" for flag in flags):
            return name

    lowered = {name.lower(): name for name in names}

    if provider == "gmail":
        for candidate in (GMAIL_DRAFTS_FOLDER, "[Google Mail]/Drafts", "Drafts"):
            if candidate.lower() in lowered:
                return lowered[candidate.lower()]
        return GMAIL_DRAFTS_FOLDER

    for candidate in HOSTINGER_DRAFTS_FALLBACKS:
        if candidate.lower() in lowered:
            return lowered[candidate.lower()]

    for name in names:
        if name.lower().endswith("drafts") or name.lower() == "draft":
            return name

    return "Drafts" if provider != "gmail" else GMAIL_DRAFTS_FOLDER
