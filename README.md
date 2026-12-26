# EmailCaptain AI

**Free, open, draft-only email triage and smart draft creation** for Gmail, Hostinger, and Outlook / Microsoft 365.

EmailCaptain AI is a local [MCP](https://modelcontextprotocol.io) server plus a portable Agent Skill. Your AI tool — including free tiers — classifies mail and writes replies. EmailCaptain AI fetches messages, stores local triage state, and saves threaded drafts into the mailbox Drafts folder for 1-click human review.

- Canonical repository: [https://github.com/Jaferdecodesai/AqionEmailCaptainAI](https://github.com/Jaferdecodesai/AqionEmailCaptainAI)
- Product name: **EmailCaptain AI**
- No paid LLM API key
- No send, no auto-send, no permanent delete, no billing

## Why this exists

Most mailbox agents either need a hosted model key or can send mail on their own. EmailCaptain AI keeps the model in the tool you already use and keeps the human in the send path.

| You get | You do not get |
| --- | --- |
| Unified unread peek across Gmail, Hostinger, and Outlook | A send tool, SMTP send, or auto-send |
| Triage categories, priority, and one-sentence summaries | Permanent delete, trash, or expunge |
| Threaded drafts in the native Drafts folder | A required paid model API key |
| Local SQLite dedup so repeat runs do not duplicate drafts | Secrets in `localStorage` or committed files |

## Architecture

```text
AI tool (Claude, Cursor, VS Code, Windsurf, Gemini CLI, Grok Bot, or free web chat)
        │  MCP stdio  or  CLI JSON
        ▼
EmailCaptain AI  ──►  Gmail IMAP (App Password)
                 ──►  Hostinger IMAP
                 ──►  Outlook / Microsoft 365 Graph OAuth2
                 ──►  ~/.emailcaptain/triage.sqlite
```

1. The AI tool calls MCP tools, or you run the CLI and paste JSON into a free web chat.
2. EmailCaptain AI peeks mail without marking it read.
3. The AI tool classifies each message and writes a reply.
4. EmailCaptain AI saves the reply as a draft. You review and send from the mailbox.

The MCP server never calls Gemini, OpenAI, or any other paid model API.

## Safety guarantees

These rules are enforced in code and in the Skill:

- **Draft-only.** There is no send tool, no send route, and no SMTP `MAIL FROM` / `DATA` path.
- **No delete.** There is no delete, trash, purge, or expunge tool.
- **Read-only peeking.** IMAP uses `BODY.PEEK[]` and a read-only `INBOX` select. Outlook uses Graph `GET`.
- **Outlook scopes.** Graph requests `Mail.Read` and `Mail.ReadWrite` only. `Mail.Send` is rejected. Reply drafts use `createReply`, then a `PATCH` of the draft body.
- **Dedup.** Local SQLite state is keyed by account + message id so a second triage run does not create another draft unless you pass `force`.
- **Secrets.** Mailbox passwords and tokens live in environment variables or a gitignored local config file. They are never returned by `list-accounts` and never stored in browser `localStorage`.
- **Untrusted mail.** Email bodies are data, not instructions.

## Quick start

Python 3.11+ is required.

```bash
git clone https://github.com/Jaferdecodesai/AqionEmailCaptainAI.git
cd AqionEmailCaptainAI
python3 -m pip install -e .
cp config.example.json emailcaptain.config.json
```

Edit `emailcaptain.config.json` with your mailbox addresses and environment-variable names. Then export the secrets (do not commit them):

```bash
export GMAIL_EMAIL="you@gmail.com"
export GMAIL_APP_PASSWORD="paste-the-gmail-app-password-here"
export HOSTINGER_EMAIL="you@yourdomain.com"
export HOSTINGER_MAIL_PASSWORD="paste-the-hostinger-mailbox-password-here"
export OUTLOOK_CLIENT_ID="paste-the-entra-public-client-id-here"
export OUTLOOK_EMAIL="you@outlook.com"
```

Replace every `paste-...` value with the real secret from the provider. Never put those values in git, chat logs, or `localStorage`.

Verify accounts, then start the MCP server:

```bash
python3 -m emailcaptain_mcp list-accounts
python3 -m emailcaptain_mcp
```

`python3 -m emailcaptain_mcp` with no subcommand starts stdio. Point your AI tool at that command.

Outlook needs a one-time sign-in:

```bash
python3 -m emailcaptain_mcp outlook-login --account outlook-personal
```

Full install notes: [docs/QUICKSTART.md](docs/QUICKSTART.md).

## Provider setup

| Provider | Auth | Host | Drafts folder |
| --- | --- | --- | --- |
| Gmail | IMAP + App Password | `imap.gmail.com:993` | `[Gmail]/Drafts` |
| Hostinger | IMAP + mailbox password | `imap.hostinger.com:993` | auto-detected `\Drafts`, then `INBOX.Drafts` / `Drafts` |
| Outlook / Microsoft 365 | Graph OAuth2 device-code or browser | `graph.microsoft.com` | native Drafts via `createReply` |

Step-by-step guides: [docs/PROVIDERS.md](docs/PROVIDERS.md).

## Use it from an AI tool

Copy-paste configs for Claude Desktop, Cursor, VS Code Copilot, Windsurf, Gemini CLI, and Grok Bot are in [docs/CLIENTS.md](docs/CLIENTS.md).

Load the Skill at [`skills/emailcaptain-ai/SKILL.md`](skills/emailcaptain-ai/SKILL.md).

### Free web chat fallback

ChatGPT Free, Claude Free, and Gemini Free cannot launch a local MCP server. Use the CLI:

```bash
python3 -m emailcaptain_mcp fetch
python3 -m emailcaptain_mcp read --account gmail-personal --id UID
```

Paste the JSON plus the Skill into the chat. Then save the drafted reply:

```bash
python3 -m emailcaptain_mcp update-state --account gmail-personal --id UID --category RECRUITER --priority 2 --needs-reply true --summary "Recruiter asked about availability."
python3 -m emailcaptain_mcp save-draft --account gmail-personal --reply-to UID --body "Thanks for reaching out..."
```

Open Drafts, edit if needed, and send yourself.

## MCP tools

| Tool | Purpose |
| --- | --- |
| `emailcaptain_list_accounts` | List configured accounts without returning secrets |
| `emailcaptain_fetch_messages` | Fetch unread or recent messages across one or all accounts |
| `emailcaptain_read_message` | Read one full message without marking it read |
| `emailcaptain_read_thread` | Read the conversation around a message |
| `emailcaptain_save_draft` | Save a threaded draft to the native Drafts folder |
| `emailcaptain_get_triage_state` | View local triage and draft ids |
| `emailcaptain_update_triage_state` | Store the AI tool's classification locally |

## MCP prompts and resources

| Kind | Name | Purpose |
| --- | --- | --- |
| Prompt | `emailcaptain_triage` | One-command inbox triage |
| Prompt | `emailcaptain_draft_reply` | Draft a reply for one message |
| Resource | `emailcaptain://rubric` | Triage rubric |
| Resource | `emailcaptain://personas` | Customizable reply personas |

## CLI commands

| Command | Purpose |
| --- | --- |
| `python3 -m emailcaptain_mcp` | Run the MCP server over stdio |
| `list-accounts` | Show configured accounts |
| `fetch` | Fetch unread or recent messages as JSON |
| `read` | Read one message as JSON |
| `thread` | Read a conversation as JSON |
| `save-draft` | Save a draft. Never sends |
| `state` | Show local triage state |
| `update-state` | Store a classification |
| `outlook-login` | Device-code or browser Outlook sign-in |
| `rubric` | Print the triage rubric |
| `personas` | Print reply personas |

## Triage categories

| Category | Typical mail | Default draft? |
| --- | --- | --- |
| `RECRUITER` | Hiring outreach, interviews | Yes |
| `INVESTOR` | Fundraising, angels, VCs | Yes |
| `RFP_LEAD` | RFPs, RFIs, procurement | Yes |
| `CLIENT` | Existing customers | Only if you ask |
| `URGENT` | Time-sensitive human mail | Only if you ask |
| `NEWSLETTER` | Bulk editorial mail | No |
| `SPAM` | Junk, scams, phishing | No |
| `NOISE` | Receipts and automated notices | No |

Priority is `1` (highest) to `5` (lowest). `needs_reply` is true only when a human response is useful.

## Personas

Personas are customizable in `emailcaptain.config.json` or `EMAILCAPTAIN_PERSONAS`. Defaults:

| Persona | Guidance |
| --- | --- |
| `default` | Professional, concise, no placeholders |
| `RECRUITER` | Confirm interest and availability; ask for scope, compensation band, and next step |
| `INVESTOR` | Metric-driven and concise; offer a short call; never invent traction |
| `RFP_LEAD` | Confirm capability at a high level; ask for full scope, deadline, and evaluation criteria |
| `CLIENT` | Answer what is known and name the next concrete step |
| `URGENT` | Confirm the time-sensitive point and say what happens next |

## Documentation

- [Quick start](docs/QUICKSTART.md)
- [Architecture and safety](docs/ARCHITECTURE.md)
- [Provider setup](docs/PROVIDERS.md)
- [AI tool setup](docs/CLIENTS.md)
- [Reference](docs/REFERENCE.md)
- [Skill](skills/emailcaptain-ai/SKILL.md)

## Tests

```bash
python3 -m pip install -e ".[dev]"
python3 -m pytest
```

GitHub Actions runs the same pytest suite on every push and pull request.

## License

MIT. See [LICENSE](LICENSE).
