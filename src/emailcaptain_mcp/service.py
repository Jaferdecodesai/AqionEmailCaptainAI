"""Shared EmailCaptain AI operations used by the MCP server and CLI."""

from __future__ import annotations

import json
from typing import Any

from emailcaptain_mcp.config import AppConfig, load_config
from emailcaptain_mcp.constants import DEFAULT_FETCH_LIMIT, MAX_FETCH_LIMIT, PRODUCT_NAME
from emailcaptain_mcp.errors import ConfigError, EmailCaptainError
from emailcaptain_mcp.providers.imap_client import ImapMailProvider
from emailcaptain_mcp.providers.outlook import OutlookGraphProvider
from emailcaptain_mcp.rubric import TRIAGE_RUBRIC, draft_instructions
from emailcaptain_mcp.state import TriageRecord, TriageStore


class EmailCaptainService:
    def __init__(self, config: AppConfig | None = None) -> None:
        self.config = config or load_config()
        self.store = TriageStore(self.config.state_db_path())

    def reload(self) -> None:
        self.config = load_config(self.config.config_path)
        self.store = TriageStore(self.config.state_db_path())

    def list_accounts(self) -> dict[str, Any]:
        return {
            "product": PRODUCT_NAME,
            "config_path": str(self.config.config_path) if self.config.config_path else None,
            "accounts": [account.public_dict() for account in self.config.accounts],
            "draft_categories": list(self.config.draft_categories),
            "notes": [
                "Passwords are never returned.",
                "EmailCaptain AI is draft-only: there is no send tool.",
            ],
        }

    def _provider(self, account_id: str) -> ImapMailProvider | OutlookGraphProvider:
        account = self.config.account(account_id)
        if not account.is_ready() and account.provider != "outlook":
            raise ConfigError(
                f"Account '{account_id}' is not fully configured. "
                "Set the mailbox email and password environment variables."
            )
        if account.provider in {"gmail", "hostinger"}:
            return ImapMailProvider(account)
        return OutlookGraphProvider(
            account,
            cache_path=self.config.token_cache_path(account.id),
        )

    def _account_ids(self, account_id: str | None) -> list[str]:
        if account_id:
            self.config.account(account_id)
            return [account_id]
        if not self.config.accounts:
            raise ConfigError(
                "No accounts configured. Copy config.example.json to emailcaptain.config.json "
                "or set GMAIL_EMAIL / HOSTINGER_EMAIL / OUTLOOK_CLIENT_ID environment variables."
            )
        return [account.id for account in self.config.accounts]

    def fetch_messages(
        self,
        *,
        account_id: str | None = None,
        unread_only: bool = True,
        limit: int = DEFAULT_FETCH_LIMIT,
        skip_drafted: bool = True,
    ) -> dict[str, Any]:
        limit = max(1, min(limit, MAX_FETCH_LIMIT))
        collected: list[dict[str, Any]] = []
        errors: list[dict[str, str]] = []
        for current_id in self._account_ids(account_id):
            try:
                provider = self._provider(current_id)
                messages = provider.list_messages(unread_only=unread_only, limit=limit)
            except EmailCaptainError as exc:
                errors.append({"account_id": current_id, "error": str(exc)})
                continue
            for message in messages:
                record = self.store.get(current_id, str(message["id"]))
                message["triage"] = record.to_dict() if record else None
                message["already_drafted"] = bool(record and record.draft_id)
                if skip_drafted and message["already_drafted"]:
                    continue
                collected.append(message)
        return {
            "unread_only": unread_only,
            "count": len(collected),
            "messages": collected,
            "errors": errors,
        }

    def read_message(self, account_id: str, message_id: str) -> dict[str, Any]:
        payload = self._provider(account_id).read_message(message_id)
        record = self.store.get(account_id, message_id)
        payload["triage"] = record.to_dict() if record else None
        payload["already_drafted"] = bool(record and record.draft_id)
        return payload

    def read_thread(self, account_id: str, message_id: str) -> dict[str, Any]:
        messages = self._provider(account_id).read_thread(message_id)
        return {"account_id": account_id, "count": len(messages), "messages": messages}

    def save_draft(
        self,
        *,
        account_id: str,
        body: str,
        reply_to_message_id: str | None = None,
        to_address: str | None = None,
        subject: str | None = None,
        force: bool = False,
    ) -> dict[str, Any]:
        if reply_to_message_id:
            self.store.assert_no_duplicate_draft(account_id, reply_to_message_id, force=force)
        result = self._provider(account_id).save_draft(
            body=body,
            reply_to_message_id=reply_to_message_id,
            to_address=to_address,
            subject=subject,
        )
        if reply_to_message_id:
            self.store.mark_draft(account_id, reply_to_message_id, str(result.get("draft_id") or "saved"))
        result["review"] = "Open the mailbox Drafts folder, edit if needed, and send yourself."
        return result

    def get_triage_state(
        self,
        *,
        account_id: str | None = None,
        message_id: str | None = None,
    ) -> dict[str, Any]:
        if account_id and message_id:
            record = self.store.get(account_id, message_id)
            return {"record": record.to_dict() if record else None}
        records = self.store.list(account_id)
        return {"count": len(records), "records": [record.to_dict() for record in records]}

    def update_triage_state(
        self,
        *,
        account_id: str,
        message_id: str,
        category: str | None = None,
        priority: int | None = None,
        needs_reply: bool | None = None,
        summary: str | None = None,
        extra: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        record = self.store.upsert(
            TriageRecord(
                account_id=account_id,
                message_id=message_id,
                category=category,
                priority=priority,
                needs_reply=needs_reply,
                summary=summary,
                extra=extra,
            )
        )
        return record.to_dict()

    def personas(self) -> dict[str, str]:
        return dict(self.config.personas)

    def rubric(self) -> str:
        return TRIAGE_RUBRIC

    def draft_guide(self, category: str | None = None) -> str:
        return draft_instructions(self.config.personas, category)


def dumps(payload: Any) -> str:
    return json.dumps(payload, indent=2, ensure_ascii=False)
