from __future__ import annotations

from emailcaptain_mcp.config import AccountConfig
from emailcaptain_mcp.providers.imap_client import ImapMailProvider


RAW = b"""From: Recruiter <recruiter@example.com>
To: Founder <founder@example.com>
Subject: Role
Message-ID: <role@example.com>
MIME-Version: 1.0
Content-Type: text/plain; charset=utf-8

Are you available next week?
"""


class FakeIMAP:
    def __init__(self) -> None:
        self.commands: list[tuple[str, tuple[object, ...]]] = []
        self.readonly = False

    def login(self, user: str, password: str) -> tuple[str, list[bytes]]:
        self.commands.append(("LOGIN", (user,)))
        return "OK", [b"Logged in"]

    def select(self, mailbox: str, readonly: bool = False) -> tuple[str, list[bytes]]:
        self.readonly = readonly
        self.commands.append(("SELECT", (mailbox, readonly)))
        return "OK", [b"1"]

    def uid(self, command: str, *args: object) -> tuple[str, list[object]]:
        self.commands.append((f"UID {command}", args))
        if command == "SEARCH":
            return "OK", [b"11"]
        if command == "FETCH":
            return "OK", [(b"11 (UID 11 BODY[] {1})", RAW)]
        raise AssertionError(command)

    def list(self) -> tuple[str, list[bytes]]:
        return "OK", [b'(\\HasNoChildren \\Drafts) "/" "[Gmail]/Drafts"']

    def append(self, folder: str, flags: str, date_time: object, raw: bytes) -> tuple[str, list[bytes]]:
        self.commands.append(("APPEND", (folder, flags)))
        self.appended = raw
        return "OK", [b"[APPENDUID 1 99] APPEND completed"]

    def logout(self) -> tuple[str, list[bytes]]:
        return "OK", [b"bye"]


def test_imap_fetch_uses_peek_and_readonly_select() -> None:
    fake = FakeIMAP()
    account = AccountConfig(
        id="gmail",
        provider="gmail",
        email="founder@example.com",
        host="imap.gmail.com",
        password="app-password",
    )
    provider = ImapMailProvider(account, imap_factory=lambda host, port: fake)  # type: ignore[arg-type, return-value]
    messages = provider.list_messages(unread_only=True, limit=10)
    assert messages[0]["id"] == "11"
    assert fake.readonly is True
    fetch_calls = [args for name, args in fake.commands if name == "UID FETCH"]
    assert fetch_calls
    assert fetch_calls[0][1] == "(BODY.PEEK[])"
    assert not any(name.startswith("STORE") for name, _ in fake.commands)


def test_imap_save_draft_appends_threaded_message() -> None:
    fake = FakeIMAP()
    account = AccountConfig(
        id="gmail",
        provider="gmail",
        email="founder@example.com",
        host="imap.gmail.com",
        password="app-password",
    )
    provider = ImapMailProvider(account, imap_factory=lambda host, port: fake)  # type: ignore[arg-type, return-value]
    result = provider.save_draft(
        body="Yes, next week works.",
        reply_to_message_id="11",
        to_address=None,
        subject=None,
    )
    assert result["folder"] == "[Gmail]/Drafts"
    assert result["sent"] is False
    raw = fake.appended.decode("utf-8")
    assert "In-Reply-To: <role@example.com>" in raw
    assert "Subject: Re: Role" in raw
    assert any(name == "APPEND" for name, _ in fake.commands)
