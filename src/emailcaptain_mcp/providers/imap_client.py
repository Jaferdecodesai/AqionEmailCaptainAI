"""Read-only IMAP access and draft APPEND for Gmail and Hostinger."""

from __future__ import annotations

import imaplib
from typing import Any, Callable

from emailcaptain_mcp.config import AccountConfig
from emailcaptain_mcp.errors import ConfigError, ProviderError
from emailcaptain_mcp.folders import detect_drafts_folder
from emailcaptain_mcp.mimeutil import (
    build_reply_draft,
    decode_header_value,
    extract_text_body,
    message_summary,
    parse_rfc822,
    reply_recipient,
    truncate_text,
)

IMAPFactory = Callable[[str, int], imaplib.IMAP4]


def default_imap_factory(host: str, port: int) -> imaplib.IMAP4:
    return imaplib.IMAP4_SSL(host, port)


class ImapMailProvider:
    """Gmail / Hostinger IMAP provider that never marks messages as read."""

    def __init__(
        self,
        account: AccountConfig,
        *,
        imap_factory: IMAPFactory | None = None,
    ) -> None:
        if not account.email or not account.password or not account.host:
            raise ConfigError(
                f"Account '{account.id}' is missing IMAP email, host, or password. "
                "Set the matching environment variable or gitignored config field."
            )
        self.account = account
        self.account_id = account.id
        self.email = account.email
        self._imap_factory = imap_factory or default_imap_factory

    def _connect(self) -> imaplib.IMAP4:
        try:
            client = self._imap_factory(self.account.host or "", self.account.port)
            client.login(self.account.email, self.account.password or "")
            return client
        except imaplib.IMAP4.error as exc:
            raise ProviderError(
                f"IMAP login failed for {self.account_id}. Check the app password and that IMAP is enabled."
            ) from exc
        except OSError as exc:
            raise ProviderError(f"Could not reach IMAP host for {self.account_id}: {exc}") from exc

    def _select_inbox_readonly(self, client: imaplib.IMAP4) -> None:
        status, _ = client.select("INBOX", readonly=True)
        if status != "OK":
            raise ProviderError(f"Could not open INBOX read-only for {self.account_id}.")

    def _uid_search(self, client: imaplib.IMAP4, criterion: str) -> list[str]:
        status, data = client.uid("SEARCH", None, criterion)
        if status != "OK":
            raise ProviderError(f"IMAP search failed for {self.account_id}.")
        raw = data[0] if data else b""
        if not raw:
            return []
        if isinstance(raw, str):
            raw = raw.encode("ascii")
        return [uid.decode("ascii") for uid in raw.split() if uid]

    def _fetch_peek(self, client: imaplib.IMAP4, uid: str) -> bytes:
        status, data = client.uid("FETCH", uid, "(BODY.PEEK[])")
        if status != "OK" or not data:
            raise ProviderError(f"IMAP fetch failed for {self.account_id} uid {uid}.")
        for item in data:
            if isinstance(item, tuple) and len(item) >= 2 and isinstance(item[1], (bytes, bytearray)):
                return bytes(item[1])
        raise ProviderError(f"IMAP fetch returned no body for {self.account_id} uid {uid}.")

    def _list_folders(self, client: imaplib.IMAP4) -> list[bytes | str]:
        status, data = client.list()
        if status != "OK" or data is None:
            return []
        return list(data)

    def drafts_folder(self, client: imaplib.IMAP4 | None = None) -> str:
        if self.account.drafts_folder:
            return self.account.drafts_folder
        owns = client is None
        conn = client or self._connect()
        try:
            return detect_drafts_folder(self._list_folders(conn), provider=self.account.provider)
        finally:
            if owns:
                self._logout(conn)

    def list_messages(self, *, unread_only: bool, limit: int) -> list[dict[str, Any]]:
        client = self._connect()
        try:
            self._select_inbox_readonly(client)
            uids = self._uid_search(client, "UNSEEN" if unread_only else "ALL")
            selected = uids[-limit:] if limit < len(uids) else uids
            selected = list(reversed(selected))
            messages: list[dict[str, Any]] = []
            for uid in selected:
                raw = self._fetch_peek(client, uid)
                parsed = parse_rfc822(raw)
                body = extract_text_body(parsed)
                preview, _ = truncate_text(body, 500)
                messages.append(
                    {
                        "account_id": self.account_id,
                        "provider": self.account.provider,
                        "id": uid,
                        "uid": uid,
                        "message_id": decode_header_value(parsed.get("Message-ID")),
                        "from": decode_header_value(parsed.get("From")),
                        "subject": decode_header_value(parsed.get("Subject")),
                        "date": decode_header_value(parsed.get("Date")),
                        "reply_to": reply_recipient(parsed),
                        "preview": preview,
                        "unread_peek": True,
                    }
                )
            return messages
        finally:
            self._logout(client)

    def read_message(self, message_id: str) -> dict[str, Any]:
        client = self._connect()
        try:
            self._select_inbox_readonly(client)
            raw = self._fetch_peek(client, message_id)
            parsed = parse_rfc822(raw)
            summary = message_summary(parsed)
            summary.update(
                {
                    "account_id": self.account_id,
                    "provider": self.account.provider,
                    "id": message_id,
                    "uid": message_id,
                }
            )
            return summary
        finally:
            self._logout(client)

    def read_thread(self, message_id: str) -> list[dict[str, Any]]:
        current = self.read_message(message_id)
        thread_ids = set(current.get("references") or [])
        if current.get("message_id"):
            thread_ids.add(str(current["message_id"]))
        if current.get("in_reply_to"):
            thread_ids.add(str(current["in_reply_to"]))

        client = self._connect()
        try:
            self._select_inbox_readonly(client)
            uids = self._uid_search(client, "ALL")
            found: list[dict[str, Any]] = [current]
            seen = {message_id}
            for uid in reversed(uids):
                if uid in seen:
                    continue
                raw = self._fetch_peek(client, uid)
                parsed = parse_rfc822(raw)
                msgid = decode_header_value(parsed.get("Message-ID"))
                refs = decode_header_value(parsed.get("References"))
                in_reply_to = decode_header_value(parsed.get("In-Reply-To"))
                haystack = f"{msgid} {refs} {in_reply_to}"
                if any(token and token in haystack for token in thread_ids):
                    summary = message_summary(parsed)
                    summary.update(
                        {
                            "account_id": self.account_id,
                            "provider": self.account.provider,
                            "id": uid,
                            "uid": uid,
                        }
                    )
                    found.append(summary)
                    seen.add(uid)
            return found
        finally:
            self._logout(client)

    def save_draft(
        self,
        *,
        body: str,
        reply_to_message_id: str | None,
        to_address: str | None,
        subject: str | None,
    ) -> dict[str, Any]:
        original: dict[str, Any] | None = None
        if reply_to_message_id:
            original = self.read_message(reply_to_message_id)

        to_value = to_address or (str(original["reply_to"]) if original else "")
        subject_value = subject or (str(original["subject"]) if original else "")
        if not to_value:
            raise ProviderError("A draft needs a recipient. Pass to_address or reply_to_message_id.")

        draft = build_reply_draft(
            from_address=self.email,
            to_address=to_value,
            subject=subject_value or "(no subject)",
            body=body,
            in_reply_to=str(original["message_id"]) if original else None,
            references=" ".join(original.get("references") or []) if original else None,
            original_message_id=str(original["message_id"]) if original else None,
        )
        raw = draft.as_bytes()

        client = self._connect()
        try:
            folder = self.drafts_folder(client)
            status, data = client.append(folder, r"\Draft", None, raw)
            if status != "OK":
                raise ProviderError(
                    f"Could not APPEND draft to '{folder}' for {self.account_id}."
                )
            return {
                "account_id": self.account_id,
                "provider": self.account.provider,
                "folder": folder,
                "draft_id": _append_uid(data) or reply_to_message_id or "appended",
                "to": to_value,
                "subject": draft["Subject"],
                "in_reply_to": draft.get("In-Reply-To"),
                "references": draft.get("References"),
                "sent": False,
            }
        finally:
            self._logout(client)

    @staticmethod
    def _logout(client: imaplib.IMAP4) -> None:
        try:
            client.logout()
        except Exception:
            pass


def _append_uid(data: Any) -> str | None:
    if not data:
        return None
    first = data[0]
    text = first.decode("utf-8", errors="replace") if isinstance(first, (bytes, bytearray)) else str(first)
    # APPENDUID response looks like: [APPENDUID 1 23] (Success)
    if "APPENDUID" in text.upper():
        parts = text.replace("[", " ").replace("]", " ").split()
        for index, part in enumerate(parts):
            if part.upper() == "APPENDUID" and index + 2 < len(parts):
                return parts[index + 2]
    return None
