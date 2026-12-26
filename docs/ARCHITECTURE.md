# EmailCaptain AI architecture and safety

Canonical repository: [https://github.com/Jaferdecodesai/AqionEmailCaptainAI](https://github.com/Jaferdecodesai/AqionEmailCaptainAI)

## Components

| Component | Role |
| --- | --- |
| MCP server (`python3 -m emailcaptain_mcp`) | Stdio tools, prompts, and resources for AI clients |
| CLI | Same operations as JSON for tools without MCP |
| Skill (`skills/emailcaptain-ai/SKILL.md`) | Vendor-neutral instructions any AI tool can load |
| Gmail / Hostinger IMAP | Read-only peek and Drafts `APPEND` |
| Outlook Graph | Read-only `GET`, `createReply`, draft `PATCH` / `POST /me/messages` |
| SQLite store | Triage results and draft ids keyed by account + message id |

The AI tool is the model. EmailCaptain AI does not call a paid LLM API.

## Data flow

1. `emailcaptain_list_accounts` shows which mailboxes are ready.
2. `emailcaptain_fetch_messages` peeks unread mail.
3. The AI tool classifies each message with the rubric.
4. `emailcaptain_update_triage_state` stores category, priority, `needs_reply`, and summary.
5. For high-value replies, the AI tool reads the message, writes a body, and calls `emailcaptain_save_draft`.
6. The human reviews the draft in Gmail, Hostinger webmail, or Outlook and sends it.

## Provider behavior

### Gmail

- IMAP `imap.gmail.com:993` with an App Password
- Drafts folder defaults to `[Gmail]/Drafts`, or the `\Drafts` special-use folder when LIST reports it

### Hostinger

- IMAP `imap.hostinger.com:993` with the hPanel mailbox password
- Drafts detection prefers `\Drafts`, then `INBOX.Drafts`, then `Drafts`

### Outlook / Microsoft 365

- MSAL public-client OAuth2, device-code or interactive browser flow
- Authority defaults to `https://login.microsoftonline.com/common`
- Delegated scopes: `offline_access`, `User.Read`, `Mail.Read`, `Mail.ReadWrite`
- Tokens cache under `~/.emailcaptain/tokens/`
- Reply drafts: `POST /me/messages/{id}/createReply`, then `PATCH` the draft body
- New drafts: `POST /me/messages` (creates a draft; does not send)

## Safety guarantees

| Guarantee | How it is enforced |
| --- | --- |
| No paid LLM key | Server and CLI have no model client |
| No send | No send tool; Outlook send URLs and `Mail.Send` raise errors |
| No delete | No delete, trash, or expunge tool |
| No mark-as-read | IMAP `BODY.PEEK[]` + `SELECT INBOX` readonly; Graph `GET` only |
| Threaded drafts | IMAP drafts set `In-Reply-To`, `References`, and `Re:` subject; Outlook uses `createReply` |
| Dedup | SQLite unique key `(account_id, message_id)`; `save_draft` refuses a second draft unless `force=true` |
| Secret handling | Env vars or gitignored config; `list-accounts` omits secrets; no `localStorage` |
| HTML mail | `text/plain` preferred; HTML-to-text fallback when plain is absent |

## Local files

| Path | Contents |
| --- | --- |
| `emailcaptain.config.json` | Gitignored account list and personas |
| `~/.emailcaptain/triage.sqlite` | Triage and draft dedup state |
| `~/.emailcaptain/tokens/` | Outlook MSAL cache |

Override the state directory with `EMAILCAPTAIN_STATE_DIR`. Override the config path with `EMAILCAPTAIN_CONFIG`.
