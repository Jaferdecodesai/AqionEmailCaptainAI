from __future__ import annotations

from pathlib import Path

from emailcaptain_mcp.config import load_config
from emailcaptain_mcp.service import EmailCaptainService


def test_list_accounts_never_returns_passwords(tmp_path: Path, monkeypatch) -> None:
    config_path = tmp_path / "emailcaptain.config.json"
    config_path.write_text(
        """
        {
          "accounts": [
            {
              "id": "gmail",
              "provider": "gmail",
              "email": "founder@example.com",
              "app_password_env": "TEST_GMAIL_APP_PASSWORD"
            }
          ]
        }
        """,
        encoding="utf-8",
    )
    monkeypatch.setenv("TEST_GMAIL_APP_PASSWORD", "super-secret-app-password")
    monkeypatch.setenv("EMAILCAPTAIN_STATE_DIR", str(tmp_path / "state"))
    service = EmailCaptainService(load_config(config_path))
    payload = service.list_accounts()
    dumped = str(payload)
    assert "super-secret-app-password" not in dumped
    assert payload["accounts"][0]["email"] == "founder@example.com"
    assert payload["accounts"][0]["configured"] is True
