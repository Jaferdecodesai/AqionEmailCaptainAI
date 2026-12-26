"""Load EmailCaptain AI account configuration from env vars or a gitignored file."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from emailcaptain_mcp.constants import (
    DEFAULT_DRAFT_CATEGORIES,
    GMAIL_IMAP_HOST,
    GMAIL_IMAP_PORT,
    HOSTINGER_IMAP_HOST,
    HOSTINGER_IMAP_PORT,
    OUTLOOK_SCOPES,
)
from emailcaptain_mcp.errors import ConfigError

DEFAULT_PERSONAS = {
    "default": "Professional, concise, and specific. No placeholders. Match the sender's language.",
    "RECRUITER": "Confirm interest and availability crisply. Ask for role scope, compensation band, and next step.",
    "INVESTOR": "Be metric-driven and concise. Offer a short call. Do not invent traction numbers.",
    "RFP_LEAD": "Confirm capability at a high level and ask for the full RFP scope, deadline, and evaluation criteria.",
    "CLIENT": "Acknowledge the request, answer what you can, and name the next concrete step.",
    "URGENT": "Reply promptly, confirm you saw the time-sensitive point, and state what you will do next.",
}


def default_state_dir() -> Path:
    override = os.environ.get("EMAILCAPTAIN_STATE_DIR")
    if override:
        return Path(override).expanduser()
    return Path.home() / ".emailcaptain"


def candidate_config_paths() -> list[Path]:
    paths: list[Path] = []
    env_path = os.environ.get("EMAILCAPTAIN_CONFIG")
    if env_path:
        paths.append(Path(env_path).expanduser())
    paths.append(Path.cwd() / "emailcaptain.config.json")
    paths.append(default_state_dir() / "config.json")
    return paths


@dataclass
class AccountConfig:
    id: str
    provider: str
    email: str
    host: str | None = None
    port: int = 993
    password: str | None = None
    client_id: str | None = None
    tenant: str = "common"
    drafts_folder: str | None = None

    def public_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "provider": self.provider,
            "email": self.email,
            "host": self.host,
            "port": self.port,
            "drafts_folder": self.drafts_folder,
            "auth": "oauth2" if self.provider == "outlook" else "imap",
            "configured": self.is_ready(),
        }

    def is_ready(self) -> bool:
        if self.provider == "outlook":
            return bool(self.client_id)
        return bool(self.email and self.password and self.host)


@dataclass
class AppConfig:
    accounts: list[AccountConfig] = field(default_factory=list)
    draft_categories: tuple[str, ...] = DEFAULT_DRAFT_CATEGORIES
    personas: dict[str, str] = field(default_factory=lambda: dict(DEFAULT_PERSONAS))
    state_dir: Path = field(default_factory=default_state_dir)
    config_path: Path | None = None

    def account(self, account_id: str) -> AccountConfig:
        for account in self.accounts:
            if account.id == account_id:
                return account
        known = ", ".join(account.id for account in self.accounts) or "(none)"
        raise ConfigError(f"Unknown account '{account_id}'. Configured accounts: {known}.")

    def state_db_path(self) -> Path:
        return self.state_dir / "triage.sqlite"

    def token_cache_path(self, account_id: str) -> Path:
        return self.state_dir / "tokens" / f"{account_id}.json"


def _env(name: str | None) -> str | None:
    if not name:
        return None
    value = os.environ.get(name)
    return value if value else None


def _password_from_mapping(raw: dict[str, Any], provider: str) -> str | None:
    env_name = raw.get("app_password_env") or raw.get("password_env")
    from_env = _env(env_name) if isinstance(env_name, str) else None
    if from_env:
        return from_env
    # Local gitignored config may hold the secret; never log it.
    if provider == "gmail":
        return raw.get("app_password") or raw.get("password") or _env("GMAIL_APP_PASSWORD")
    if provider == "hostinger":
        return raw.get("password") or _env("HOSTINGER_MAIL_PASSWORD") or _env("HOSTINGER_PASS")
    return raw.get("password")


def _account_from_mapping(raw: dict[str, Any]) -> AccountConfig:
    provider = str(raw.get("provider") or "").strip().lower()
    if provider not in {"gmail", "hostinger", "outlook"}:
        raise ConfigError("Each account needs provider gmail, hostinger, or outlook.")
    account_id = str(raw.get("id") or raw.get("email") or provider).strip()
    email = str(raw.get("email") or "").strip()
    if not account_id:
        raise ConfigError("Each account needs an id.")

    if provider == "gmail":
        host = str(raw.get("host") or GMAIL_IMAP_HOST)
        port = int(raw.get("port") or GMAIL_IMAP_PORT)
        password = _password_from_mapping(raw, provider)
        if not email:
            email = _env("GMAIL_EMAIL") or ""
        return AccountConfig(
            id=account_id,
            provider=provider,
            email=email,
            host=host,
            port=port,
            password=password,
            drafts_folder=raw.get("drafts_folder"),
        )

    if provider == "hostinger":
        host = str(raw.get("host") or HOSTINGER_IMAP_HOST)
        port = int(raw.get("port") or HOSTINGER_IMAP_PORT)
        password = _password_from_mapping(raw, provider)
        if not email:
            email = _env("HOSTINGER_EMAIL") or ""
        return AccountConfig(
            id=account_id,
            provider=provider,
            email=email,
            host=host,
            port=port,
            password=password,
            drafts_folder=raw.get("drafts_folder"),
        )

    client_id = raw.get("client_id") or _env(raw.get("client_id_env") if isinstance(raw.get("client_id_env"), str) else None)
    client_id = client_id or _env("OUTLOOK_CLIENT_ID")
    if not email:
        email = _env("OUTLOOK_EMAIL") or ""
    return AccountConfig(
        id=account_id,
        provider="outlook",
        email=email,
        client_id=str(client_id) if client_id else None,
        tenant=str(raw.get("tenant") or os.environ.get("OUTLOOK_TENANT") or "common"),
    )


def _accounts_from_env() -> list[AccountConfig]:
    accounts: list[AccountConfig] = []
    gmail_email = _env("GMAIL_EMAIL")
    gmail_pass = _env("GMAIL_APP_PASSWORD") or _env("GMAIL_APP_PASS")
    if gmail_email and gmail_pass:
        accounts.append(
            AccountConfig(
                id="gmail",
                provider="gmail",
                email=gmail_email,
                host=GMAIL_IMAP_HOST,
                port=GMAIL_IMAP_PORT,
                password=gmail_pass,
            )
        )
    hostinger_email = _env("HOSTINGER_EMAIL")
    hostinger_pass = _env("HOSTINGER_MAIL_PASSWORD") or _env("HOSTINGER_PASS")
    if hostinger_email and hostinger_pass:
        accounts.append(
            AccountConfig(
                id="hostinger",
                provider="hostinger",
                email=hostinger_email,
                host=HOSTINGER_IMAP_HOST,
                port=HOSTINGER_IMAP_PORT,
                password=hostinger_pass,
            )
        )
    outlook_client = _env("OUTLOOK_CLIENT_ID")
    if outlook_client:
        accounts.append(
            AccountConfig(
                id="outlook",
                provider="outlook",
                email=_env("OUTLOOK_EMAIL") or "",
                client_id=outlook_client,
                tenant=_env("OUTLOOK_TENANT") or "common",
            )
        )
    return accounts


def load_config(path: Path | None = None) -> AppConfig:
    config_path = path
    payload: dict[str, Any] = {}
    if config_path is None:
        for candidate in candidate_config_paths():
            if candidate.is_file():
                config_path = candidate
                break
    if config_path is not None:
        try:
            payload = json.loads(config_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise ConfigError(f"Config file {config_path} is not valid JSON: {exc}") from exc

    accounts = [_account_from_mapping(item) for item in payload.get("accounts", [])]
    if not accounts:
        accounts = _accounts_from_env()

    personas = dict(DEFAULT_PERSONAS)
    personas.update({str(k): str(v) for k, v in (payload.get("personas") or {}).items()})
    personas_path = os.environ.get("EMAILCAPTAIN_PERSONAS")
    if personas_path:
        extra = json.loads(Path(personas_path).expanduser().read_text(encoding="utf-8"))
        personas.update({str(k): str(v) for k, v in extra.items()})

    draft_categories = tuple(payload.get("draft_categories") or DEFAULT_DRAFT_CATEGORIES)
    state_dir = Path(payload["state_dir"]).expanduser() if payload.get("state_dir") else default_state_dir()
    return AppConfig(
        accounts=accounts,
        draft_categories=draft_categories,
        personas=personas,
        state_dir=state_dir,
        config_path=config_path,
    )


def outlook_scopes() -> tuple[str, ...]:
    return OUTLOOK_SCOPES
