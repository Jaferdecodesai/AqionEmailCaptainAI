"""Provider protocol shared by IMAP and Microsoft Graph."""

from __future__ import annotations

from typing import Any, Protocol


class MailProvider(Protocol):
    account_id: str
    email: str

    def list_messages(self, *, unread_only: bool, limit: int) -> list[dict[str, Any]]:
        ...

    def read_message(self, message_id: str) -> dict[str, Any]:
        ...

    def read_thread(self, message_id: str) -> list[dict[str, Any]]:
        ...

    def save_draft(
        self,
        *,
        body: str,
        reply_to_message_id: str | None,
        to_address: str | None,
        subject: str | None,
    ) -> dict[str, Any]:
        ...
