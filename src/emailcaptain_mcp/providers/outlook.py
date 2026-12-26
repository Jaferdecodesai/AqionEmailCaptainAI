"""Outlook / Microsoft 365 Graph client. Draft-only: Mail.Send is never requested."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Callable
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

from emailcaptain_mcp.config import AccountConfig
from emailcaptain_mcp.constants import (
    FORBIDDEN_OUTLOOK_SCOPES,
    OUTLOOK_AUTHORITY_TEMPLATE,
    OUTLOOK_GRAPH_BASE,
    OUTLOOK_SCOPES,
)
from emailcaptain_mcp.errors import ConfigError, DraftOnlyError, ProviderError
from emailcaptain_mcp.mimeutil import html_to_text, truncate_text

HttpFn = Callable[[str, str, dict[str, str], bytes | None], tuple[int, dict[str, Any] | list[Any] | str]]


def assert_outlook_url_allowed(url: str) -> None:
    lowered = url.lower()
    if "/send" in lowered or "sendmail" in lowered:
        raise DraftOnlyError("Outlook send URLs are forbidden. EmailCaptain AI is draft-only.")


def assert_outlook_scopes(scopes: tuple[str, ...] | list[str]) -> None:
    for scope in scopes:
        if scope in FORBIDDEN_OUTLOOK_SCOPES or scope.endswith("Mail.Send"):
            raise DraftOnlyError("Mail.Send is forbidden. EmailCaptain AI requests Mail.Read and Mail.ReadWrite only.")


def default_http(
    method: str,
    url: str,
    headers: dict[str, str],
    body: bytes | None,
) -> tuple[int, dict[str, Any] | list[Any] | str]:
    assert_outlook_url_allowed(url)
    request = Request(url, data=body, headers=headers, method=method)
    try:
        with urlopen(request, timeout=30) as response:
            raw = response.read().decode("utf-8")
            payload: dict[str, Any] | list[Any] | str
            if not raw:
                payload = {}
            else:
                try:
                    payload = json.loads(raw)
                except json.JSONDecodeError:
                    payload = raw
            return response.status, payload
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise ProviderError(f"Microsoft Graph {method} failed ({exc.code}): {detail[:500]}") from exc
    except URLError as exc:
        raise ProviderError(f"Microsoft Graph request failed: {exc.reason}") from exc


class OutlookTokenStore:
    """MSAL token cache on disk. Never uses browser localStorage."""

    def __init__(self, cache_path: Path) -> None:
        self.cache_path = cache_path
        self.cache_path.parent.mkdir(parents=True, exist_ok=True)

    def load(self) -> Any:
        import msal

        cache = msal.SerializableTokenCache()
        if self.cache_path.is_file():
            cache.deserialize(self.cache_path.read_text(encoding="utf-8"))
        return cache

    def save(self, cache: Any) -> None:
        if getattr(cache, "has_state_changed", False):
            self.cache_path.write_text(cache.serialize(), encoding="utf-8")
            try:
                self.cache_path.chmod(0o600)
            except OSError:
                pass


class OutlookAuth:
    def __init__(self, account: AccountConfig, cache_path: Path) -> None:
        if not account.client_id:
            raise ConfigError(
                f"Outlook account '{account.id}' needs OUTLOOK_CLIENT_ID or client_id in config."
            )
        assert_outlook_scopes(OUTLOOK_SCOPES)
        self.account = account
        self.store = OutlookTokenStore(cache_path)

    def _app(self) -> Any:
        import msal

        cache = self.store.load()
        authority = OUTLOOK_AUTHORITY_TEMPLATE.format(tenant=self.account.tenant or "common")
        app = msal.PublicClientApplication(
            self.account.client_id,
            authority=authority,
            token_cache=cache,
        )
        app._emailcaptain_cache = cache  # type: ignore[attr-defined]
        return app

    def acquire_token_silent(self) -> str | None:
        app = self._app()
        accounts = app.get_accounts()
        if not accounts:
            return None
        result = app.acquire_token_silent(list(OUTLOOK_SCOPES), account=accounts[0])
        self.store.save(app._emailcaptain_cache)  # type: ignore[attr-defined]
        if result and "access_token" in result:
            return str(result["access_token"])
        return None

    def initiate_device_flow(self) -> dict[str, Any]:
        app = self._app()
        flow = app.initiate_device_flow(scopes=list(OUTLOOK_SCOPES))
        if "user_code" not in flow:
            raise ProviderError(f"Could not start Outlook device login: {json.dumps(flow)}")
        flow["_app"] = app
        return flow

    def complete_device_flow(self, flow: dict[str, Any]) -> str:
        app = flow.get("_app") or self._app()
        result = app.acquire_token_by_device_flow(flow)
        self.store.save(getattr(app, "_emailcaptain_cache", self.store.load()))
        if "access_token" not in result:
            raise ProviderError(
                f"Outlook login failed: {result.get('error_description') or result.get('error')}"
            )
        return str(result["access_token"])

    def acquire_token_interactive(self) -> str:
        app = self._app()
        result = app.acquire_token_interactive(scopes=list(OUTLOOK_SCOPES))
        self.store.save(app._emailcaptain_cache)  # type: ignore[attr-defined]
        if "access_token" not in result:
            raise ProviderError(
                f"Outlook interactive login failed: {result.get('error_description') or result.get('error')}"
            )
        return str(result["access_token"])


class OutlookGraphProvider:
    def __init__(
        self,
        account: AccountConfig,
        *,
        token: str | None = None,
        token_provider: Callable[[], str] | None = None,
        http: HttpFn | None = None,
        cache_path: Path | None = None,
    ) -> None:
        self.account = account
        self.account_id = account.id
        self.email = account.email
        self._token = token
        self._token_provider = token_provider
        self._http = http or default_http
        self._auth = None if token or token_provider else OutlookAuth(account, cache_path or Path("."))

    def _access_token(self) -> str:
        if self._token:
            return self._token
        if self._token_provider:
            return self._token_provider()
        assert self._auth is not None
        token = self._auth.acquire_token_silent()
        if not token:
            raise ProviderError(
                f"Outlook account '{self.account_id}' is not signed in. "
                "Run: python -m emailcaptain_mcp outlook-login --account "
                f"{self.account_id}"
            )
        return token

    def _request(
        self,
        method: str,
        path: str,
        *,
        query: dict[str, str] | None = None,
        payload: dict[str, Any] | None = None,
    ) -> Any:
        url = path if path.startswith("http") else f"{OUTLOOK_GRAPH_BASE}{path}"
        if query:
            url = f"{url}?{urlencode(query)}"
        assert_outlook_url_allowed(url)
        headers = {
            "Authorization": f"Bearer {self._access_token()}",
            "Accept": "application/json",
        }
        body = None
        if payload is not None:
            headers["Content-Type"] = "application/json"
            body = json.dumps(payload).encode("utf-8")
        status, data = self._http(method, url, headers, body)
        if status >= 400:
            raise ProviderError(f"Microsoft Graph {method} {path} failed ({status}).")
        return data

    def list_messages(self, *, unread_only: bool, limit: int) -> list[dict[str, Any]]:
        query = {
            "$top": str(limit),
            "$orderby": "receivedDateTime desc",
            "$select": "id,subject,from,replyTo,receivedDateTime,isRead,bodyPreview,conversationId,internetMessageId",
        }
        if unread_only:
            query["$filter"] = "isRead eq false"
        data = self._request("GET", "/me/messages", query=query)
        values = data.get("value", []) if isinstance(data, dict) else []
        messages = []
        for item in values:
            sender = ((item.get("from") or {}).get("emailAddress") or {})
            messages.append(
                {
                    "account_id": self.account_id,
                    "provider": "outlook",
                    "id": item.get("id"),
                    "message_id": item.get("internetMessageId"),
                    "conversation_id": item.get("conversationId"),
                    "from": sender.get("address") or sender.get("name"),
                    "subject": item.get("subject"),
                    "date": item.get("receivedDateTime"),
                    "preview": item.get("bodyPreview"),
                    "is_read": item.get("isRead"),
                    "unread_peek": True,
                }
            )
        return messages

    def read_message(self, message_id: str) -> dict[str, Any]:
        encoded = quote(message_id, safe="")
        item = self._request(
            "GET",
            f"/me/messages/{encoded}",
            query={
                "$select": "id,subject,from,toRecipients,ccRecipients,replyTo,receivedDateTime,"
                "body,conversationId,internetMessageId,internetMessageHeaders,isRead"
            },
        )
        if not isinstance(item, dict):
            raise ProviderError("Microsoft Graph returned an unexpected message payload.")
        return self._normalize_message(item)

    def read_thread(self, message_id: str) -> list[dict[str, Any]]:
        current = self.read_message(message_id)
        conversation_id = current.get("conversation_id")
        if not conversation_id:
            return [current]
        safe_id = str(conversation_id).replace("'", "''")
        data = self._request(
            "GET",
            "/me/messages",
            query={
                "$filter": f"conversationId eq '{safe_id}'",
                "$orderby": "receivedDateTime asc",
                "$select": "id,subject,from,toRecipients,replyTo,receivedDateTime,body,"
                "conversationId,internetMessageId,isRead",
            },
        )
        values = data.get("value", []) if isinstance(data, dict) else []
        return [self._normalize_message(item) for item in values] or [current]

    def save_draft(
        self,
        *,
        body: str,
        reply_to_message_id: str | None,
        to_address: str | None,
        subject: str | None,
    ) -> dict[str, Any]:
        if reply_to_message_id:
            encoded = quote(reply_to_message_id, safe="")
            created = self._request("POST", f"/me/messages/{encoded}/createReply", payload={})
            if not isinstance(created, dict) or not created.get("id"):
                raise ProviderError("Microsoft Graph createReply did not return a draft id.")
            draft_id = str(created["id"])
            patch: dict[str, Any] = {"body": {"contentType": "Text", "content": body}}
            if subject:
                patch["subject"] = subject
            if to_address:
                patch["toRecipients"] = [{"emailAddress": {"address": to_address}}]
            updated = self._request("PATCH", f"/me/messages/{quote(draft_id, safe='')}", payload=patch)
            draft = updated if isinstance(updated, dict) else created
        else:
            if not to_address:
                raise ProviderError("A new Outlook draft needs to_address.")
            draft = self._request(
                "POST",
                "/me/messages",
                payload={
                    "subject": subject or "(no subject)",
                    "body": {"contentType": "Text", "content": body},
                    "toRecipients": [{"emailAddress": {"address": to_address}}],
                },
            )
            if not isinstance(draft, dict):
                raise ProviderError("Microsoft Graph did not return the created draft.")
            draft_id = str(draft.get("id") or "")

        return {
            "account_id": self.account_id,
            "provider": "outlook",
            "folder": "Drafts",
            "draft_id": draft.get("id") if isinstance(draft, dict) else draft_id,
            "to": to_address,
            "subject": (draft.get("subject") if isinstance(draft, dict) else subject),
            "conversation_id": draft.get("conversationId") if isinstance(draft, dict) else None,
            "sent": False,
        }

    def _normalize_message(self, item: dict[str, Any]) -> dict[str, Any]:
        body = item.get("body") or {}
        content = str(body.get("content") or "")
        if str(body.get("contentType") or "").lower() == "html":
            content = html_to_text(content)
        content, truncated = truncate_text(content)
        sender = ((item.get("from") or {}).get("emailAddress") or {})
        reply_to_list = item.get("replyTo") or []
        reply_to = ""
        if reply_to_list:
            reply_to = ((reply_to_list[0] or {}).get("emailAddress") or {}).get("address") or ""
        headers = {
            str(header.get("name")): str(header.get("value"))
            for header in (item.get("internetMessageHeaders") or [])
            if header.get("name")
        }
        return {
            "account_id": self.account_id,
            "provider": "outlook",
            "id": item.get("id"),
            "message_id": item.get("internetMessageId"),
            "conversation_id": item.get("conversationId"),
            "from": sender.get("address") or sender.get("name"),
            "to": ", ".join(
                ((recip.get("emailAddress") or {}).get("address") or "")
                for recip in (item.get("toRecipients") or [])
            ),
            "reply_to": reply_to or sender.get("address") or "",
            "subject": item.get("subject"),
            "date": item.get("receivedDateTime"),
            "in_reply_to": headers.get("In-Reply-To"),
            "references": headers.get("References"),
            "body": content,
            "truncated": truncated,
            "is_read": item.get("isRead"),
        }
