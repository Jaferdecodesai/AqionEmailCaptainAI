# EmailCaptain AI provider setup

Canonical repository: [https://github.com/Jaferdecodesai/AqionEmailCaptainAI](https://github.com/Jaferdecodesai/AqionEmailCaptainAI)

The full provider guide lives in [`docs/PROVIDERS.md`](../../../docs/PROVIDERS.md).

Never commit real passwords, app passwords, or tokens. Prefer environment variables. A local `emailcaptain.config.json` is gitignored.

## Gmail (IMAP + App Password)

1. Turn on 2-Step Verification.
2. Create an App Password at [Google App Passwords](https://myaccount.google.com/apppasswords).
3. Enable IMAP.
4. Set `GMAIL_EMAIL` and `GMAIL_APP_PASSWORD`.

IMAP host: `imap.gmail.com:993`. Drafts default to `[Gmail]/Drafts`.

## Hostinger (IMAP)

1. In hPanel, open Emails and use that mailbox password.
2. Set `HOSTINGER_EMAIL` and `HOSTINGER_MAIL_PASSWORD`.

IMAP host: `imap.hostinger.com:993`. Drafts detection prefers `\Drafts`, then `INBOX.Drafts`, then `Drafts`.

## Outlook / Microsoft 365 (Graph OAuth2)

Request `Mail.Read` and `Mail.ReadWrite` only. Never request `Mail.Send`.

1. Register a public client app for personal and work/school accounts.
2. Enable public client flows.
3. Add delegated `User.Read`, `Mail.Read`, `Mail.ReadWrite`, and `offline_access`.
4. Set `OUTLOOK_CLIENT_ID`.
5. Run `python3 -m emailcaptain_mcp outlook-login --account outlook-personal`.

Reply drafts use Graph `createReply`. Tokens cache under `~/.emailcaptain/tokens/`, never in `localStorage`.
