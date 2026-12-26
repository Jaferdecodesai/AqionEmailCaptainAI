from __future__ import annotations

from emailcaptain_mcp.mimeutil import build_references, build_reply_draft, parse_rfc822


ORIGINAL = b"""From: Client <client@example.com>
To: Founder <founder@example.com>
Subject: Proposal
Message-ID: <orig-123@example.com>
References: <older@example.com>
MIME-Version: 1.0
Content-Type: text/plain; charset=utf-8

Can you send a quote?
"""


def test_imap_draft_sets_threading_headers() -> None:
    original = parse_rfc822(ORIGINAL)
    draft = build_reply_draft(
        from_address="founder@example.com",
        to_address="client@example.com",
        subject=original["Subject"],
        body="Happy to send a quote this week.",
        original_message_id=original["Message-ID"],
        references=original["References"],
    )
    assert draft["Subject"] == "Re: Proposal"
    assert draft["In-Reply-To"] == "<orig-123@example.com>"
    assert "<older@example.com>" in draft["References"]
    assert "<orig-123@example.com>" in draft["References"]
    raw = draft.as_bytes().decode("utf-8")
    assert "In-Reply-To: <orig-123@example.com>" in raw
    assert "References:" in raw


def test_references_do_not_duplicate_message_id() -> None:
    refs = build_references("<orig-123@example.com>", "<orig-123@example.com>")
    assert refs == "<orig-123@example.com>"
