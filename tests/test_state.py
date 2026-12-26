from __future__ import annotations

from pathlib import Path

import pytest

from emailcaptain_mcp.errors import DuplicateDraftError
from emailcaptain_mcp.state import TriageRecord, TriageStore


def test_triage_round_trip(tmp_path: Path) -> None:
    store = TriageStore(tmp_path / "triage.sqlite")
    store.upsert(
        TriageRecord(
            account_id="gmail",
            message_id="42",
            category="INVESTOR",
            priority=1,
            needs_reply=True,
            summary="Investor asked for a call.",
        )
    )
    record = store.get("gmail", "42")
    assert record is not None
    assert record.category == "INVESTOR"
    assert record.needs_reply is True


def test_duplicate_drafts_are_blocked(tmp_path: Path) -> None:
    store = TriageStore(tmp_path / "triage.sqlite")
    store.mark_draft("gmail", "42", "draft-1")
    with pytest.raises(DuplicateDraftError):
        store.assert_no_duplicate_draft("gmail", "42")
    store.assert_no_duplicate_draft("gmail", "42", force=True)


def test_accounts_are_deduped_separately(tmp_path: Path) -> None:
    store = TriageStore(tmp_path / "triage.sqlite")
    store.mark_draft("gmail", "42", "draft-1")
    store.assert_no_duplicate_draft("hostinger", "42")
