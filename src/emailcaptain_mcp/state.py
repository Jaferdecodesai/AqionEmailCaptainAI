"""Local SQLite triage and draft-dedup state."""

from __future__ import annotations

import json
import sqlite3
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from emailcaptain_mcp.errors import DuplicateDraftError


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


@dataclass
class TriageRecord:
    account_id: str
    message_id: str
    category: str | None = None
    priority: int | None = None
    needs_reply: bool | None = None
    summary: str | None = None
    draft_id: str | None = None
    extra: dict[str, Any] | None = None
    updated_at: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "account_id": self.account_id,
            "message_id": self.message_id,
            "category": self.category,
            "priority": self.priority,
            "needs_reply": self.needs_reply,
            "summary": self.summary,
            "draft_id": self.draft_id,
            "extra": self.extra or {},
            "updated_at": self.updated_at,
        }


class TriageStore:
    """Persist triage results keyed by account + message id."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._init()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS triage (
                    account_id TEXT NOT NULL,
                    message_id TEXT NOT NULL,
                    category TEXT,
                    priority INTEGER,
                    needs_reply INTEGER,
                    summary TEXT,
                    draft_id TEXT,
                    extra TEXT,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (account_id, message_id)
                )
                """
            )

    def get(self, account_id: str, message_id: str) -> TriageRecord | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM triage WHERE account_id = ? AND message_id = ?",
                (account_id, message_id),
            ).fetchone()
        return self._row_to_record(row) if row else None

    def list(
        self,
        account_id: str | None = None,
        *,
        drafted_only: bool = False,
    ) -> list[TriageRecord]:
        query = "SELECT * FROM triage"
        clauses: list[str] = []
        params: list[Any] = []
        if account_id:
            clauses.append("account_id = ?")
            params.append(account_id)
        if drafted_only:
            clauses.append("draft_id IS NOT NULL AND draft_id != ''")
        if clauses:
            query += " WHERE " + " AND ".join(clauses)
        query += " ORDER BY updated_at DESC"
        with self._connect() as conn:
            rows = conn.execute(query, params).fetchall()
        return [self._row_to_record(row) for row in rows]

    def upsert(self, record: TriageRecord) -> TriageRecord:
        existing = self.get(record.account_id, record.message_id)
        merged = TriageRecord(
            account_id=record.account_id,
            message_id=record.message_id,
            category=record.category if record.category is not None else (existing.category if existing else None),
            priority=record.priority if record.priority is not None else (existing.priority if existing else None),
            needs_reply=record.needs_reply if record.needs_reply is not None else (existing.needs_reply if existing else None),
            summary=record.summary if record.summary is not None else (existing.summary if existing else None),
            draft_id=record.draft_id if record.draft_id is not None else (existing.draft_id if existing else None),
            extra=record.extra if record.extra is not None else (existing.extra if existing else {}),
            updated_at=utc_now(),
        )
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO triage (
                    account_id, message_id, category, priority, needs_reply,
                    summary, draft_id, extra, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(account_id, message_id) DO UPDATE SET
                    category = excluded.category,
                    priority = excluded.priority,
                    needs_reply = excluded.needs_reply,
                    summary = excluded.summary,
                    draft_id = excluded.draft_id,
                    extra = excluded.extra,
                    updated_at = excluded.updated_at
                """,
                (
                    merged.account_id,
                    merged.message_id,
                    merged.category,
                    merged.priority,
                    None if merged.needs_reply is None else int(merged.needs_reply),
                    merged.summary,
                    merged.draft_id,
                    json.dumps(merged.extra or {}),
                    merged.updated_at,
                ),
            )
        return merged

    def assert_no_duplicate_draft(self, account_id: str, message_id: str, *, force: bool = False) -> None:
        existing = self.get(account_id, message_id)
        if existing and existing.draft_id and not force:
            raise DuplicateDraftError(
                f"A draft already exists for {account_id}/{message_id} "
                f"(draft_id={existing.draft_id}). Pass force=true only if the user asked to replace it."
            )

    def mark_draft(self, account_id: str, message_id: str, draft_id: str) -> TriageRecord:
        return self.upsert(
            TriageRecord(account_id=account_id, message_id=message_id, draft_id=draft_id)
        )

    @staticmethod
    def _row_to_record(row: sqlite3.Row) -> TriageRecord:
        extra_raw = row["extra"] or "{}"
        try:
            extra = json.loads(extra_raw)
        except json.JSONDecodeError:
            extra = {}
        needs = row["needs_reply"]
        return TriageRecord(
            account_id=row["account_id"],
            message_id=row["message_id"],
            category=row["category"],
            priority=row["priority"],
            needs_reply=None if needs is None else bool(needs),
            summary=row["summary"],
            draft_id=row["draft_id"],
            extra=extra,
            updated_at=row["updated_at"],
        )
