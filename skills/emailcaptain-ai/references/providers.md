# EmailCaptain AI provider setup

Never commit real passwords, app passwords, or tokens. Prefer environment variables. A local `emailcaptain.config.json` is gitignored.

Copy `config.example.json` to `emailcaptain.config.json` and fill in emails and env var names. Do not paste secrets into the example file.

## Gmail (IMAP + App Password)

1. Turn on 2-Step Verification for the Google account.
2. Create an App Password at [Google App Passwords](https://myaccount.google.com/apppasswords).
3. Enable IMAP in Gmail settings.
4. Set:

```bash
export GMAIL_EMAIL="you@gmail.com"
export GMAIL_APP_PASSWORD="xxxx xxxx xxxx xxxx"
```

IMAP host: `imap.gmail.com:993`. Drafts default to `[Gmail]/Drafts`.

Use the App Password. Do not use the normal Google account password.

## Hostinger (IMAP)

1. In hPanel, open Emails and use that mailbox password. Hostinger does not issue a separate app password.
2. Confirm IMAP is available for the mailbox.
3. Set:

```bash
export HOSTINGER_EMAIL="you@yourdomain.com"
export HOSTINGER_MAIL_PASSWORD="mailbox-password"
```

IMAP host: `imap.hostinger.com:993`. Drafts detection prefers the `\Drafts` special-use folder, then `INBOX.Drafts`, then `Drafts`.

## Outlook / Microsoft 365 (Graph OAuth2)

EmailCaptain AI requests `Mail.Read` and `Mail.ReadWrite` only. It never requests `Mail.Send`.

1. Open [Microsoft Entra admin center](https://entra.microsoft.com/) or [Azure App registrations](https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade).
2. Register a public client app. Supported account types: personal Microsoft accounts and work/school accounts (`common`).
3. Enable **Allow public client flows**.
4. Add delegated permissions: `User.Read`, `Mail.Read`, `Mail.ReadWrite`, `offline_access`. Do not add `Mail.Send`.
5. Copy the Application (client) ID.

```bash
export OUTLOOK_CLIENT_ID="your-public-client-id"
export OUTLOOK_EMAIL="you@outlook.com"
python -m emailcaptain_mcp outlook-login --account outlook
```

Device-code login prints a URL and code. Tokens are cached under `~/.emailcaptain/tokens/`, never in browser `localStorage`.

For a local browser sign-in instead of device code:

```bash
python -m emailcaptain_mcp outlook-login --account outlook --interactive
```

Reply drafts use Graph `createReply`, then a PATCH of the draft body. New drafts use `POST /me/messages`, which creates a draft and does not send.
