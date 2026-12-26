from __future__ import annotations

from email.message import EmailMessage

from emailcaptain_mcp.mimeutil import (
    build_reply_draft,
    extract_text_body,
    html_to_text,
    parse_rfc822,
    reply_recipient,
    reply_subject,
)


HTML_ONLY = b"""From: Recruiter <recruiter@example.com>
To: Founder <founder@example.com>
Reply-To: Hiring Team <hiring@example.com>
Subject: Staff engineer role
Message-ID: <html-only@example.com>
MIME-Version: 1.0
Content-Type: text/html; charset=utf-8

<html><body><p>Hello,</p><p>Are you open to a <b>staff</b> role?</p>
<script>alert('xss')</script></body></html>
"""

MULTIPART_HTML_FALLBACK = b"""From: Investor <vc@example.com>
To: Founder <founder@example.com>
Subject: Intro
Message-ID: <multi@example.com>
MIME-Version: 1.0
Content-Type: multipart/alternative; boundary="b1"

--b1
Content-Type: text/html; charset=utf-8

<p>We would like to learn more about the round.</p>
--b1--
"""


def test_html_only_email_falls_back_to_text() -> None:
    msg = parse_rfc822(HTML_ONLY)
    body = extract_text_body(msg)
    assert "staff" in body.lower()
    assert "alert" not in body
    assert "<p>" not in body


def test_multipart_without_plain_uses_html() -> None:
    msg = parse_rfc822(MULTIPART_HTML_FALLBACK)
    body = extract_text_body(msg)
    assert "learn more about the round" in body.lower()


def test_html_to_text_strips_tags() -> None:
    assert "Hello" in html_to_text("<div>Hello<br>world</div>")


def test_reply_recipient_prefers_reply_to() -> None:
    msg = parse_rfc822(HTML_ONLY)
    assert reply_recipient(msg) == "hiring@example.com"


def test_reply_subject_adds_re_once() -> None:
    assert reply_subject("Staff engineer role") == "Re: Staff engineer role"
    assert reply_subject("Re: Staff engineer role") == "Re: Staff engineer role"


def test_plain_multipart_prefers_text_plain() -> None:
    message = EmailMessage()
    message["From"] = "a@example.com"
    message["Subject"] = "Both parts"
    message.set_content("plain body")
    message.add_alternative("<p>html body</p>", subtype="html")
    assert extract_text_body(message) == "plain body"
