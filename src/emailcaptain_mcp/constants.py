"""Shared EmailCaptain AI constants."""

from __future__ import annotations

PRODUCT_NAME = "EmailCaptain AI"
GITHUB_REPOSITORY = "Jaferdecodesai/AqionEmailCaptainAI"

GMAIL_IMAP_HOST = "imap.gmail.com"
GMAIL_IMAP_PORT = 993
GMAIL_DRAFTS_FOLDER = "[Gmail]/Drafts"

HOSTINGER_IMAP_HOST = "imap.hostinger.com"
HOSTINGER_IMAP_PORT = 993
HOSTINGER_DRAFTS_FALLBACKS = ("INBOX.Drafts", "Drafts", "INBOX/Drafts")

OUTLOOK_AUTHORITY_TEMPLATE = "https://login.microsoftonline.com/{tenant}"
OUTLOOK_GRAPH_BASE = "https://graph.microsoft.com/v1.0"
OUTLOOK_SCOPES = ("offline_access", "User.Read", "Mail.Read", "Mail.ReadWrite")
FORBIDDEN_OUTLOOK_SCOPES = ("Mail.Send", "Mail.Send.Shared")

TRIAGE_CATEGORIES = (
    "RECRUITER",
    "INVESTOR",
    "RFP_LEAD",
    "CLIENT",
    "URGENT",
    "NEWSLETTER",
    "SPAM",
    "NOISE",
)

DEFAULT_DRAFT_CATEGORIES = ("RECRUITER", "INVESTOR", "RFP_LEAD")

CHARACTER_LIMIT = 25_000
DEFAULT_FETCH_LIMIT = 25
MAX_FETCH_LIMIT = 100

FORBIDDEN_TOOL_TOKENS = (
    "send",
    "smtp",
    "delete",
    "trash",
    "purge",
    "expunge",
    "charge",
    "billing",
)
