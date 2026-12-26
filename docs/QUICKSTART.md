# EmailCaptain AI quick start

Canonical repository: [https://github.com/Jaferdecodesai/AqionEmailCaptainAI](https://github.com/Jaferdecodesai/AqionEmailCaptainAI)

## 1. Install

```bash
git clone https://github.com/Jaferdecodesai/AqionEmailCaptainAI.git
cd AqionEmailCaptainAI
python3 -m pip install -e .
```

Python 3.11 or newer is required. The install adds the `emailcaptain` and `emailcaptain-mcp` commands and the `python3 -m emailcaptain_mcp` entrypoint.

## 2. Configure accounts

Copy the example file. It contains no secrets:

```bash
cp config.example.json emailcaptain.config.json
```

`emailcaptain.config.json` is gitignored. Put mailbox addresses and environment-variable names there. Put the actual passwords and client id in the environment:

```bash
export EMAILCAPTAIN_CONFIG="$PWD/emailcaptain.config.json"
export GMAIL_APP_PASSWORD="paste-the-gmail-app-password-here"
export HOSTINGER_MAIL_PASSWORD="paste-the-hostinger-mailbox-password-here"
export OUTLOOK_CLIENT_ID="paste-the-entra-public-client-id-here"
```

You can also skip the JSON file and set `GMAIL_EMAIL`, `HOSTINGER_EMAIL`, and `OUTLOOK_CLIENT_ID` directly. See [PROVIDERS.md](PROVIDERS.md).

## 3. Check the setup

```bash
python3 -m emailcaptain_mcp list-accounts
```

The output lists account ids and whether each account is configured. It never prints passwords.

If Outlook is configured but not signed in:

```bash
python3 -m emailcaptain_mcp outlook-login --account outlook-personal
```

## 4. Connect an AI tool

- MCP clients: [CLIENTS.md](CLIENTS.md)
- Skill: [`skills/emailcaptain-ai/SKILL.md`](../skills/emailcaptain-ai/SKILL.md)
- Free web chat: run `fetch` / `read`, paste JSON into the chat, then `save-draft`

## 5. First triage

Ask the AI tool:

> Triage my unread mail with EmailCaptain AI. Save drafts only for recruiter, investor, and RFP messages. Do not send anything.

Or run:

```bash
python3 -m emailcaptain_mcp fetch
```

Then classify the JSON yourself or with a free chat model, and save drafts for the messages that need a reply.

## 6. Review and send

Open the mailbox Drafts folder. Edit the draft if needed. Send it yourself. EmailCaptain AI never sends.
