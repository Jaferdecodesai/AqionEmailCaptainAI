from __future__ import annotations

from emailcaptain_mcp.folders import detect_drafts_folder, parse_list_line


GMAIL_LIST = [
    b'(\\HasNoChildren) "/" "INBOX"',
    b'(\\HasNoChildren \\Drafts) "/" "[Gmail]/Drafts"',
    b'(\\HasNoChildren \\Sent) "/" "[Gmail]/Sent Mail"',
]

HOSTINGER_SPECIAL = [
    b'(\\HasNoChildren) "." "INBOX"',
    b'(\\HasNoChildren \\Drafts) "." "INBOX.Drafts"',
]

HOSTINGER_NO_SPECIAL = [
    b'(\\HasNoChildren) "." "INBOX"',
    b'(\\HasNoChildren) "." "INBOX.Drafts"',
    b'(\\HasNoChildren) "." "INBOX.Sent"',
]


def test_parse_gmail_drafts_flag() -> None:
    flags, name = parse_list_line(GMAIL_LIST[1])  # type: ignore[misc]
    assert name == "[Gmail]/Drafts"
    assert r"\Drafts" in flags


def test_gmail_detects_gmail_drafts_folder() -> None:
    assert detect_drafts_folder(GMAIL_LIST, provider="gmail") == "[Gmail]/Drafts"


def test_gmail_defaults_when_list_is_empty() -> None:
    assert detect_drafts_folder([], provider="gmail") == "[Gmail]/Drafts"


def test_hostinger_detects_special_use_drafts() -> None:
    assert detect_drafts_folder(HOSTINGER_SPECIAL, provider="hostinger") == "INBOX.Drafts"


def test_hostinger_falls_back_to_inbox_drafts() -> None:
    assert detect_drafts_folder(HOSTINGER_NO_SPECIAL, provider="hostinger") == "INBOX.Drafts"


def test_hostinger_falls_back_to_drafts_name() -> None:
    lines = [b'(\\HasNoChildren) "/" "INBOX"', b'(\\HasNoChildren) "/" "Drafts"']
    assert detect_drafts_folder(lines, provider="hostinger") == "Drafts"
