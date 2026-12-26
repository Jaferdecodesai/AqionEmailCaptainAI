# EmailCaptain AI

Draft-only mailbox triage and smart reply drafts for Gmail, Hostinger, and Outlook / Microsoft 365.

This repository is `EmailCapainAI`. The product name is **EmailCaptain AI**.

The MCP server runs locally over stdio. The AI tool you already use — including free tiers — classifies mail and writes drafts. EmailCaptain AI does not call a paid LLM API.

## What it does

- Poll Gmail (IMAP + App Password), Hostinger (IMAP), and Outlook (Microsoft Graph OAuth2).
- Peek unread mail without marking it read.
- Let the AI tool triage into `RECRUITER`, `INVESTOR`, `RFP_LEAD`, `CLIENT`, `URGENT`, `NEWSLETTER`, `SPAM`, or `NOISE`.
- Save threaded replies into the native Drafts folder for human review.
- Remember triage and draft ids locally so repeat runs do not create duplicate drafts.

There is no send tool, no auto-send, no permanent delete, and no billing.

## Install

Python 3.11+ is required.

```bash
git clone https://github.com/Jaferdecodesai/EmailCapainAI.git
cd EmailCapainAI
python3 -m pip install -e .
```

Copy `config.example.json` to `emailcaptain.config.json` (gitignored) or export the environment variables in [provider setup](skills/emailcaptain-ai/references/providers.md).

## MCP server

```bash
python -m emailcaptain_mcp
```

That starts stdio. Point Claude Desktop, Cursor, VS Code, Windsurf, or Gemini CLI at the same command. Copy-paste configs are in [client setup](skills/emailcaptain-ai/references/clients.md).

Tools:

- `emailcaptain_list_accounts`
- `emailcaptain_fetch_messages`
- `emailcaptain_read_message`
- `emailcaptain_read_thread`
- `emailcaptain_save_draft`
- `emailcaptain_get_triage_state`
- `emailcaptain_update_triage_state`

Prompts: `emailcaptain_triage`, `emailcaptain_draft_reply`.

## Skill

Load [`skills/emailcaptain-ai/SKILL.md`](skills/emailcaptain-ai/SKILL.md) in Cursor, Claude Code, Claude Desktop, Windsurf, VS Code, Gemini CLI, or Grok Bot. For ChatGPT Free, Claude Free, or Gemini Free, paste the Skill and use the CLI fallback.

## CLI fallback

```bash
python -m emailcaptain_mcp list-accounts
python -m emailcaptain_mcp fetch
python -m emailcaptain_mcp read --account gmail --id UID
python -m emailcaptain_mcp save-draft --account gmail --reply-to UID --body "Thanks..."
python -m emailcaptain_mcp outlook-login --account outlook
```

## Tests

```bash
python3 -m pip install -e ".[dev]"
python3 -m pytest
```

## Safety

- IMAP fetch uses `BODY.PEEK[]` and a read-only INBOX select.
- Outlook uses Graph GET for reads and `createReply` / `POST /me/messages` for drafts.
- Graph scopes are `Mail.Read` and `Mail.ReadWrite`. `Mail.Send` is rejected.
- Secrets stay in environment variables or a gitignored config file. They are never written to `localStorage`.
