# EmailCaptain AI provider setup

Canonical repository: [https://github.com/Jaferdecodesai/AqionEmailCaptainAI](https://github.com/Jaferdecodesai/AqionEmailCaptainAI)

Never commit real passwords, app passwords, or tokens. Prefer environment variables. A local `emailcaptain.config.json` is gitignored.

Copy `config.example.json` to `emailcaptain.config.json` and fill in emails and env var names. Do not paste secrets into the example file.

## Gmail (IMAP + App Password)

Drafts folder: `[Gmail]/Drafts`.

1. Turn on 2-Step Verification for the Google account.
2. Create an App Password at [Google App Passwords](https://myaccount.google.com/apppasswords).
3. Enable IMAP in Gmail settings.
4. Export the address and App Password:

```bash
export GMAIL_EMAIL="you@gmail.com"
export GMAIL_APP_PASSWORD="paste-the-gmail-app-password-here"
```

IMAP host: `imap.gmail.com:993`.

Use the App Password. Do not use the normal Google account password.

## Hostinger (IMAP)

Drafts folder: auto-detected `\Drafts`, falling back to `INBOX.Drafts` or `Drafts`.

1. In hPanel, open Emails and use that mailbox password. Hostinger does not issue a separate app password.
2. Confirm IMAP is available for the mailbox.
3. Export:

```bash
export HOSTINGER_EMAIL="you@yourdomain.com"
export HOSTINGER_MAIL_PASSWORD="paste-the-hostinger-mailbox-password-here"
```

IMAP host: `imap.hostinger.com:993`.

## Outlook / Microsoft 365 (Graph OAuth2)

EmailCaptain AI requests `Mail.Read` and `Mail.ReadWrite` only. It never requests `Mail.Send`.

1. Open [Microsoft Entra admin center](https://entra.microsoft.com/) or [Azure App registrations](https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade).
2. Register a public client app. Supported account types: personal Microsoft accounts and work/school accounts (`common`).
3. Enable **Allow public client flows**.
4. Add delegated permissions: `User.Read`, `Mail.Read`, `Mail.ReadWrite`, `offline_access`. Do not add `Mail.Send`.
5. Copy the Application (client) ID.

```bash
export OUTLOOK_CLIENT_ID="paste-the-entra-public-client-id-here"
export OUTLOOK_EMAIL="you@outlook.com"
python3 -m emailcaptain_mcp outlook-login --account outlook-personal
```

Device-code login prints a URL and code. Tokens are cached under `~/.emailcaptain/tokens/`, never in browser `localStorage`.

For a local browser sign-in instead of device code:

```bash
python3 -m emailcaptain_mcp outlook-login --account outlook-personal --interactive
```

Reply drafts use Graph `createReply`, then a `PATCH` of the draft body. New drafts use `POST /me/messages`, which creates a draft and does not send.

## Config file shape

```json
{
  "accounts": [
    {
      "id": "gmail-personal",
      "provider": "gmail",
      "email": "you@gmail.com",
      "app_password_env": "GMAIL_APP_PASSWORD"
    },
    {
      "id": "hostinger-work",
      "provider": "hostinger",
      "email": "you@yourdomain.com",
      "password_env": "HOSTINGER_MAIL_PASSWORD"
    },
    {
      "id": "outlook-personal",
      "provider": "outlook",
      "email": "you@outlook.com",
      "client_id_env": "OUTLOOK_CLIENT_ID",
      "tenant": "common"
    }
  ]
}
```

Optional per-account `drafts_folder` overrides auto-detection.
