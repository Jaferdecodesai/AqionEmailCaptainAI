# EmailCaptain AI reference

Canonical repository: [https://github.com/Jaferdecodesai/AqionEmailCaptainAI](https://github.com/Jaferdecodesai/AqionEmailCaptainAI)

## MCP tools

| Tool | Read-only | Purpose |
| --- | --- | --- |
| `emailcaptain_list_accounts` | Yes | List configured accounts without secrets |
| `emailcaptain_fetch_messages` | Yes | Fetch unread or recent messages; optional `account_id`, `limit`, `skip_drafted` |
| `emailcaptain_read_message` | Yes | Read one full message (`account_id`, `message_id`) |
| `emailcaptain_read_thread` | Yes | Read the conversation around a message |
| `emailcaptain_save_draft` | No | Save a threaded draft; optional `force` to replace a recorded draft |
| `emailcaptain_get_triage_state` | Yes | View local triage records |
| `emailcaptain_update_triage_state` | No | Store category, priority, `needs_reply`, and summary |

There is no send tool and no delete tool.

## MCP prompts

| Prompt | Arguments | Purpose |
| --- | --- | --- |
| `emailcaptain_triage` | `account_id` (`all` or one id) | One-command inbox triage |
| `emailcaptain_draft_reply` | `account_id`, `message_id`, optional `category` | Draft one reply and save it |

## MCP resources

| URI | Purpose |
| --- | --- |
| `emailcaptain://rubric` | Triage rubric |
| `emailcaptain://personas` | Reply personas as JSON |

## CLI

| Command | Purpose |
| --- | --- |
| `python3 -m emailcaptain_mcp` | MCP stdio server |
| `python3 -m emailcaptain_mcp serve` | Same as above |
| `list-accounts` | Configured accounts |
| `fetch [--account ID] [--recent] [--limit N] [--include-drafted]` | Message list JSON |
| `read --account ID --id MESSAGE` | Full message JSON |
| `thread --account ID --id MESSAGE` | Conversation JSON |
| `save-draft --account ID --body TEXT [--reply-to ID] [--to ADDR] [--subject TEXT] [--force]` | Save a draft |
| `state [--account ID] [--id MESSAGE]` | Local triage state |
| `update-state --account ID --id MESSAGE [--category NAME] [--priority 1-5] [--needs-reply true\|false] [--summary TEXT]` | Store classification |
| `outlook-login [--account ID] [--interactive]` | Outlook OAuth |
| `rubric` | Print rubric |
| `personas [--category NAME]` | Print personas or draft guide |

## Triage categories

| Category | Meaning |
| --- | --- |
| `RECRUITER` | Hiring outreach, interviews, talent partners |
| `INVESTOR` | Fundraising, angels, VCs, capital intros |
| `RFP_LEAD` | RFPs, RFIs, procurement, scoped opportunities |
| `CLIENT` | Existing customers and delivery mail |
| `URGENT` | Time-sensitive human mail that is not spam |
| `NEWSLETTER` | Bulk editorial mail |
| `SPAM` | Unsolicited junk, scams, phishing |
| `NOISE` | Receipts, notifications, low-value automated mail |

Each classification also stores:

- `priority`: 1 (highest) to 5 (lowest)
- `needs_reply`: boolean
- `summary`: one sentence

Default draft categories: `RECRUITER`, `INVESTOR`, `RFP_LEAD`.

## Personas

| Key | Default guidance |
| --- | --- |
| `default` | Professional, concise, and specific. No placeholders. Match the sender's language. |
| `RECRUITER` | Confirm interest and availability crisply. Ask for role scope, compensation band, and next step. |
| `INVESTOR` | Be metric-driven and concise. Offer a short call. Do not invent traction numbers. |
| `RFP_LEAD` | Confirm capability at a high level and ask for the full RFP scope, deadline, and evaluation criteria. |
| `CLIENT` | Acknowledge the request, answer what you can, and name the next concrete step. |
| `URGENT` | Reply promptly, confirm you saw the time-sensitive point, and state what you will do next. |

Override personas in `emailcaptain.config.json` under `personas`, or point `EMAILCAPTAIN_PERSONAS` at a JSON file.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `EMAILCAPTAIN_CONFIG` | Path to gitignored config JSON |
| `EMAILCAPTAIN_STATE_DIR` | Directory for SQLite state and Outlook tokens |
| `EMAILCAPTAIN_PERSONAS` | Optional personas JSON file |
| `GMAIL_EMAIL` / `GMAIL_APP_PASSWORD` | Gmail IMAP |
| `HOSTINGER_EMAIL` / `HOSTINGER_MAIL_PASSWORD` | Hostinger IMAP |
| `OUTLOOK_CLIENT_ID` / `OUTLOOK_EMAIL` / `OUTLOOK_TENANT` | Outlook Graph |
