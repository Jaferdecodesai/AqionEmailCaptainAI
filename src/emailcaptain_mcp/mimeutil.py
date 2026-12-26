"""RFC 5322 parsing, HTML-to-text fallback, and reply threading helpers."""

from __future__ import annotations

import html
import re
from email import policy
from email.header import decode_header, make_header
from email.message import EmailMessage, Message
from email.parser import BytesParser
from email.utils import getaddresses, parseaddr
from html.parser import HTMLParser
from typing import Iterable

from emailcaptain_mcp.constants import CHARACTER_LIMIT

_RE_PREFIX = re.compile(r"^\s*re\s*:", re.IGNORECASE)
_MSGID_RE = re.compile(r"<[^>]+>")


class _HTMLToText(HTMLParser):
    """Minimal HTML-to-text converter that skips script and style content."""

    _BLOCK = {
        "p",
        "div",
        "br",
        "tr",
        "li",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "blockquote",
        "section",
        "article",
        "header",
        "footer",
        "table",
        "ul",
        "ol",
        "pre",
    }
    _SKIP = {"script", "style", "noscript", "head"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._chunks: list[str] = []
        self._skip_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        lowered = tag.lower()
        if lowered in self._SKIP:
            self._skip_depth += 1
            return
        if self._skip_depth:
            return
        if lowered in self._BLOCK:
            self._chunks.append("\n")
        if lowered == "li":
            self._chunks.append("- ")

    def handle_endtag(self, tag: str) -> None:
        lowered = tag.lower()
        if lowered in self._SKIP and self._skip_depth:
            self._skip_depth -= 1
            return
        if self._skip_depth:
            return
        if lowered in self._BLOCK:
            self._chunks.append("\n")

    def handle_data(self, data: str) -> None:
        if self._skip_depth:
            return
        self._chunks.append(data)

    def text(self) -> str:
        raw = html.unescape("".join(self._chunks))
        raw = raw.replace("\xa0", " ")
        raw = re.sub(r"[ \t]+\n", "\n", raw)
        raw = re.sub(r"\n{3,}", "\n\n", raw)
        return raw.strip()


def decode_header_value(value: str | None) -> str:
    """Decode RFC 2047 encoded header text."""
    if not value:
        return ""
    try:
        return str(make_header(decode_header(value)))
    except Exception:
        parts = decode_header(value)
        decoded: list[str] = []
        for part, encoding in parts:
            if isinstance(part, bytes):
                decoded.append(part.decode(encoding or "utf-8", errors="replace"))
            else:
                decoded.append(part)
        return "".join(decoded)


def html_to_text(raw_html: str) -> str:
    """Convert HTML email bodies to readable plain text."""
    parser = _HTMLToText()
    try:
        parser.feed(raw_html)
        parser.close()
    except Exception:
        stripped = re.sub(r"(?is)<(script|style).*?>.*?</\1>", " ", raw_html)
        stripped = re.sub(r"(?s)<[^>]+>", " ", stripped)
        return html.unescape(stripped)
    return parser.text()


def _decode_payload(part: Message) -> str:
    payload = part.get_payload(decode=True)
    if payload is None:
        raw = part.get_payload()
        return raw if isinstance(raw, str) else ""
    charset = part.get_content_charset() or "utf-8"
    try:
        return payload.decode(charset, errors="replace")
    except LookupError:
        return payload.decode("utf-8", errors="replace")


def _is_attachment(part: Message) -> bool:
    disposition = str(part.get("Content-Disposition") or "").lower()
    return "attachment" in disposition


def extract_bodies(msg: Message) -> tuple[str, str]:
    """Return (plain_text, html_text) from a MIME message."""
    plain_parts: list[str] = []
    html_parts: list[str] = []

    if msg.is_multipart():
        for part in msg.walk():
            if part.is_multipart() or _is_attachment(part):
                continue
            content_type = part.get_content_type()
            if content_type == "text/plain":
                plain_parts.append(_decode_payload(part))
            elif content_type == "text/html":
                html_parts.append(_decode_payload(part))
    else:
        content_type = msg.get_content_type()
        decoded = _decode_payload(msg)
        if content_type == "text/html":
            html_parts.append(decoded)
        else:
            plain_parts.append(decoded)

    plain = "\n".join(part.strip() for part in plain_parts if part and part.strip())
    html_body = "\n".join(part.strip() for part in html_parts if part and part.strip())
    return plain, html_body


def extract_text_body(msg: Message) -> str:
    """Prefer text/plain; fall back to HTML-to-text when plain is absent."""
    plain, html_body = extract_bodies(msg)
    if plain:
        return plain
    if html_body:
        return html_to_text(html_body)
    return ""


def parse_rfc822(raw: bytes | str) -> Message:
    """Parse a raw RFC 5322 message."""
    data = raw.encode("utf-8") if isinstance(raw, str) else raw
    return BytesParser(policy=policy.default).parsebytes(data)


def header_addresses(msg: Message, header: str) -> list[str]:
    values = msg.get_all(header, [])
    decoded = [decode_header_value(value) for value in values]
    return [addr for _, addr in getaddresses(decoded) if addr]


def reply_recipient(msg: Message) -> str:
    """Use Reply-To when present, otherwise From."""
    reply_to = header_addresses(msg, "Reply-To")
    if reply_to:
        return reply_to[0]
    from_header = decode_header_value(msg.get("From"))
    _, address = parseaddr(from_header)
    return address


def reply_subject(subject: str) -> str:
    cleaned = decode_header_value(subject).strip() or "(no subject)"
    if _RE_PREFIX.match(cleaned):
        return cleaned
    return f"Re: {cleaned}"


def normalize_message_id(value: str | None) -> str:
    if not value:
        return ""
    match = _MSGID_RE.search(value)
    if match:
        return match.group(0)
    stripped = value.strip()
    if not stripped:
        return ""
    if stripped.startswith("<") and stripped.endswith(">"):
        return stripped
    return f"<{stripped}>"


def parse_references(value: str | None) -> list[str]:
    if not value:
        return []
    found = _MSGID_RE.findall(value)
    if found:
        return found
    return [normalize_message_id(part) for part in value.split() if part.strip()]


def build_references(original_references: str | None, original_message_id: str | None) -> str:
    refs = parse_references(original_references)
    msgid = normalize_message_id(original_message_id)
    if msgid and msgid not in refs:
        refs.append(msgid)
    return " ".join(refs)


def sanitize_header(value: str, limit: int = 255) -> str:
    return re.sub(r"[\r\n]+", " ", value).strip()[:limit]


def truncate_text(text: str, limit: int = CHARACTER_LIMIT) -> tuple[str, bool]:
    if len(text) <= limit:
        return text, False
    return text[:limit] + "\n\n[truncated]", True


def build_reply_draft(
    *,
    from_address: str,
    to_address: str,
    subject: str,
    body: str,
    in_reply_to: str | None = None,
    references: str | None = None,
    original_message_id: str | None = None,
) -> EmailMessage:
    """Build a threaded RFC 5322 draft suitable for IMAP APPEND."""
    message = EmailMessage()
    message["From"] = sanitize_header(from_address)
    message["To"] = sanitize_header(to_address)
    message["Subject"] = sanitize_header(reply_subject(subject), limit=998)
    msgid = normalize_message_id(in_reply_to or original_message_id)
    if msgid:
        message["In-Reply-To"] = msgid
        refs = build_references(references, msgid)
        if refs:
            message["References"] = refs
    message.set_content(body)
    return message


def message_summary(msg: Message, body: str | None = None) -> dict[str, object]:
    text = body if body is not None else extract_text_body(msg)
    text, truncated = truncate_text(text)
    return {
        "from": decode_header_value(msg.get("From")),
        "to": decode_header_value(msg.get("To")),
        "cc": decode_header_value(msg.get("Cc")),
        "reply_to": reply_recipient(msg),
        "subject": decode_header_value(msg.get("Subject")),
        "date": decode_header_value(msg.get("Date")),
        "message_id": normalize_message_id(msg.get("Message-ID")),
        "in_reply_to": normalize_message_id(msg.get("In-Reply-To")),
        "references": parse_references(msg.get("References")),
        "body": text,
        "truncated": truncated,
    }


def join_ids(values: Iterable[str]) -> str:
    return " ".join(normalize_message_id(value) for value in values if value)
