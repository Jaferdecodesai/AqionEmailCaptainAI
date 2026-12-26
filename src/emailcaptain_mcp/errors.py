"""Actionable EmailCaptain AI errors."""

from __future__ import annotations


class EmailCaptainError(Exception):
    """Base error with a message safe to show to an MCP client."""


class ConfigError(EmailCaptainError):
    """Account configuration is missing or invalid."""


class ProviderError(EmailCaptainError):
    """A mailbox provider request failed."""


class DraftOnlyError(EmailCaptainError):
    """A send, delete, or other forbidden mailbox action was attempted."""


class DuplicateDraftError(EmailCaptainError):
    """A draft already exists for this account and message."""
