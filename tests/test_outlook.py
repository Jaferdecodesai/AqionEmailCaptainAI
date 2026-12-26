from __future__ import annotations

from typing import Any
from urllib.parse import unquote_plus

import pytest

from emailcaptain_mcp.config import AccountConfig
from emailcaptain_mcp.constants import OUTLOOK_SCOPES
from emailcaptain_mcp.errors import DraftOnlyError
from emailcaptain_mcp.providers.outlook import (
    OutlookGraphProvider,
    assert_outlook_scopes,
    assert_outlook_url_allowed,
)


class FakeGraph:
    def __init__(self) -> None:
        self.calls: list[tuple[str, str, dict[str, Any] | None]] = []

    def __call__(
        self,
        method: str,
        url: str,
        headers: dict[str, str],
        body: bytes | None,
    ) -> tuple[int, dict[str, Any] | list[Any] | str]:
        import json

        payload = json.loads(body.decode("utf-8")) if body else None
        self.calls.append((method, url, payload))
        assert "Mail.Send" not in headers.get("Authorization", "")
        if method == "GET" and "/me/messages?" in url:
            return 200, {
                "value": [
                    {
                        "id": "msg-1",
                        "subject": "RFP",
                        "from": {"emailAddress": {"address": "buyer@example.com"}},
                        "receivedDateTime": "2026-12-01T00:00:00Z",
                        "isRead": False,
                        "bodyPreview": "Please quote",
                        "conversationId": "conv-1",
                        "internetMessageId": "<rfp@example.com>",
                    }
                ]
            }
        if method == "GET" and url.rstrip("/").endswith("/me/messages/msg-1") or (
            method == "GET" and "/me/messages/msg-1?" in url
        ):
            return 200, {
                "id": "msg-1",
                "subject": "RFP",
                "from": {"emailAddress": {"address": "buyer@example.com"}},
                "replyTo": [],
                "toRecipients": [{"emailAddress": {"address": "me@example.com"}}],
                "receivedDateTime": "2026-12-01T00:00:00Z",
                "conversationId": "conv-1",
                "internetMessageId": "<rfp@example.com>",
                "isRead": False,
                "body": {"contentType": "HTML", "content": "<p>Please send a <b>quote</b>.</p>"},
            }
        if method == "POST" and url.endswith("/me/messages/msg-1/createReply"):
            return 201, {"id": "draft-9", "subject": "Re: RFP", "conversationId": "conv-1", "isDraft": True}
        if method == "PATCH" and url.endswith("/me/messages/draft-9"):
            return 200, {
                "id": "draft-9",
                "subject": "Re: RFP",
                "conversationId": "conv-1",
                "isDraft": True,
                "body": payload.get("body") if payload else {},
            }
        if method == "POST" and url.endswith("/me/messages"):
            return 201, {"id": "draft-new", "subject": payload.get("subject") if payload else "", "isDraft": True}
        raise AssertionError(f"unexpected Graph call {method} {url}")


def _provider(fake: FakeGraph) -> OutlookGraphProvider:
    account = AccountConfig(
        id="outlook",
        provider="outlook",
        email="me@example.com",
        client_id="public-client-id",
    )
    return OutlookGraphProvider(account, token="test-token", http=fake)


def test_outlook_scopes_exclude_mail_send() -> None:
    assert "Mail.Send" not in OUTLOOK_SCOPES
    assert "Mail.Read" in OUTLOOK_SCOPES
    assert "Mail.ReadWrite" in OUTLOOK_SCOPES
    with pytest.raises(DraftOnlyError):
        assert_outlook_scopes(["Mail.ReadWrite", "Mail.Send"])


def test_outlook_send_urls_are_rejected() -> None:
    with pytest.raises(DraftOnlyError):
        assert_outlook_url_allowed("https://graph.microsoft.com/v1.0/me/sendMail")
    with pytest.raises(DraftOnlyError):
        assert_outlook_url_allowed("https://graph.microsoft.com/v1.0/me/messages/abc/send")


def test_outlook_list_uses_get_and_does_not_patch_read_state() -> None:
    fake = FakeGraph()
    messages = _provider(fake).list_messages(unread_only=True, limit=10)
    assert messages[0]["id"] == "msg-1"
    assert all(call[0] == "GET" for call in fake.calls)
    assert any("isRead eq false" in unquote_plus(call[1]) for call in fake.calls)


def test_outlook_read_converts_html() -> None:
    fake = FakeGraph()
    message = _provider(fake).read_message("msg-1")
    assert "quote" in message["body"].lower()
    assert "<b>" not in message["body"]
    assert all(call[0] == "GET" for call in fake.calls)


def test_outlook_reply_draft_uses_createreply_then_patch() -> None:
    fake = FakeGraph()
    result = _provider(fake).save_draft(
        body="Thanks, we can share a quote tomorrow.",
        reply_to_message_id="msg-1",
        to_address=None,
        subject=None,
    )
    assert result["draft_id"] == "draft-9"
    assert result["sent"] is False
    methods = [call[0] for call in fake.calls]
    assert methods == ["POST", "PATCH"]
    assert fake.calls[0][1].endswith("/me/messages/msg-1/createReply")
    assert all("/send" not in call[1].lower() for call in fake.calls)
