"""CLI fallback for AI tools that cannot run MCP servers."""

from __future__ import annotations

import argparse
import json
import sys
from typing import Any

from emailcaptain_mcp.constants import PRODUCT_NAME
from emailcaptain_mcp.errors import EmailCaptainError
from emailcaptain_mcp.providers.outlook import OutlookAuth
from emailcaptain_mcp.service import EmailCaptainService, dumps


def _print(payload: Any) -> None:
    sys.stdout.write(dumps(payload) + "\n")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="emailcaptain",
        description=f"{PRODUCT_NAME} CLI. Draft-only mailbox triage for any AI tool.",
    )
    sub = parser.add_subparsers(dest="command")

    sub.add_parser("serve", help="Run the MCP server over stdio.")
    sub.add_parser("list-accounts", help="List configured accounts.")

    fetch = sub.add_parser("fetch", help="Fetch unread or recent messages as JSON.")
    fetch.add_argument("--account", dest="account_id")
    fetch.add_argument("--recent", action="store_true", help="Include already-read messages.")
    fetch.add_argument("--limit", type=int, default=25)
    fetch.add_argument("--include-drafted", action="store_true")

    read = sub.add_parser("read", help="Read one full message as JSON.")
    read.add_argument("--account", dest="account_id", required=True)
    read.add_argument("--id", dest="message_id", required=True)

    thread = sub.add_parser("thread", help="Read a conversation as JSON.")
    thread.add_argument("--account", dest="account_id", required=True)
    thread.add_argument("--id", dest="message_id", required=True)

    draft = sub.add_parser("save-draft", help="Save a draft to the native Drafts folder. Never sends.")
    draft.add_argument("--account", dest="account_id", required=True)
    draft.add_argument("--body", required=True)
    draft.add_argument("--reply-to", dest="reply_to_message_id")
    draft.add_argument("--to", dest="to_address")
    draft.add_argument("--subject")
    draft.add_argument("--force", action="store_true")

    state = sub.add_parser("state", help="Show local triage state.")
    state.add_argument("--account", dest="account_id")
    state.add_argument("--id", dest="message_id")

    update = sub.add_parser("update-state", help="Store a triage classification locally.")
    update.add_argument("--account", dest="account_id", required=True)
    update.add_argument("--id", dest="message_id", required=True)
    update.add_argument("--category")
    update.add_argument("--priority", type=int)
    update.add_argument("--needs-reply", choices=["true", "false"])
    update.add_argument("--summary")

    login = sub.add_parser("outlook-login", help="Sign in to Outlook with device code or browser OAuth.")
    login.add_argument("--account", dest="account_id", default="outlook")
    login.add_argument("--interactive", action="store_true", help="Use a local browser instead of device code.")

    sub.add_parser("rubric", help="Print the triage rubric.")
    personas = sub.add_parser("personas", help="Print reply personas.")
    personas.add_argument("--category")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if not args.command or args.command == "serve":
        from emailcaptain_mcp.server import run_stdio

        run_stdio()
        return 0

    try:
        service = EmailCaptainService()
        if args.command == "list-accounts":
            _print(service.list_accounts())
        elif args.command == "fetch":
            _print(
                service.fetch_messages(
                    account_id=args.account_id,
                    unread_only=not args.recent,
                    limit=args.limit,
                    skip_drafted=not args.include_drafted,
                )
            )
        elif args.command == "read":
            _print(service.read_message(args.account_id, args.message_id))
        elif args.command == "thread":
            _print(service.read_thread(args.account_id, args.message_id))
        elif args.command == "save-draft":
            _print(
                service.save_draft(
                    account_id=args.account_id,
                    body=args.body,
                    reply_to_message_id=args.reply_to_message_id,
                    to_address=args.to_address,
                    subject=args.subject,
                    force=args.force,
                )
            )
        elif args.command == "state":
            _print(service.get_triage_state(account_id=args.account_id, message_id=args.message_id))
        elif args.command == "update-state":
            needs = None if args.needs_reply is None else args.needs_reply == "true"
            _print(
                service.update_triage_state(
                    account_id=args.account_id,
                    message_id=args.message_id,
                    category=args.category,
                    priority=args.priority,
                    needs_reply=needs,
                    summary=args.summary,
                )
            )
        elif args.command == "outlook-login":
            account = service.config.account(args.account_id)
            auth = OutlookAuth(account, service.config.token_cache_path(account.id))
            if args.interactive:
                auth.acquire_token_interactive()
                _print({"ok": True, "account_id": account.id, "mode": "interactive"})
            else:
                flow = auth.initiate_device_flow()
                sys.stderr.write(str(flow.get("message") or "") + "\n")
                sys.stderr.flush()
                auth.complete_device_flow(flow)
                _print({"ok": True, "account_id": account.id, "mode": "device_code"})
        elif args.command == "rubric":
            sys.stdout.write(service.rubric())
        elif args.command == "personas":
            if args.category:
                sys.stdout.write(service.draft_guide(args.category))
            else:
                _print(service.personas())
        else:
            parser.error(f"Unknown command {args.command}")
        return 0
    except EmailCaptainError as exc:
        sys.stderr.write(json.dumps({"error": str(exc)}) + "\n")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
