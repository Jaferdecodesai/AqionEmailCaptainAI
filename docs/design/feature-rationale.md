# Feature rationale

Competitor notes were fetched on 9 Nov 2026. They justify which mailbox jobs are worth doing. They are not integrations, and broad marketing claims are not treated as verified product behavior.

| Source | What was used | What was not built |
| --- | --- | --- |
| [SaneBox learn](https://www.sanebox.com/learn) | Later, news, needs-a-reply, and follow-up reminders as categories and in-app reminders | SaneLater training, Digest email, SaneBlackHole, and any send of a draft |
| [Shortwave docs](https://www.shortwave.com/docs/) | Bundles by category, snooze, and an editable reply that stays in the provider | Inline model replies while assistance is off, star as a separate provider feature |
| [Clean Email features](https://clean.email/features) | Sender, age, and size groups, a dry-run before apply, an activity-minded result, and pinned exclusions | Blind unsubscribe fetches, auto-trash, and rules that delete |
| [Fyxer](https://www.fyxer.com/) | Gmail and Outlook connect, draft in the provider, and disconnect | Unverified organizer claims |
| Superhuman homepage | Follow-up is a real job | No detailed Superhuman behavior is claimed |

## Implemented

- Suggested versus applied categories: Needs reply, Important, Later, Newsletters, Notifications. A different choice is stored as a correction for that sender.
- Archive and undo only after the provider accepts the change. The response says `verified`.
- Trash and undo stay reversible. Pinned, starred, and `EC_PINNED` messages are excluded from cleanup and cannot be trashed or archived from these routes.
- Cleanup preview is exact ids. Confirming the selection does not itself trash; each trash call is separate and verified.
- Sender rules dry-run by default. Apply requires `confirm: true` and `dryRun: false`. Trash is rejected.
- Reply drafts accept Reply-To, In-Reply-To, References, and attachments, then return the provider draft id and the provider drafts folder. Saving a draft is not undoable. Retries with the same idempotency key do not create a second draft.
- Reminders default to Asia/Dubai. `due` is calculated from the scheduled time. A client `replied: true` flag is rejected. Automatic cancellation happens only when a sync of that same mailbox shows a later message in the same thread sent from the mailbox address. Manual cancel is a separate `mode: "manual"` action and does not claim a reply. The API never says the reminder was delivered.
- Cleanup and rule applies require a signed permit that names the workspace, mailbox, action, message ids, and expiry. A boolean `confirmed` flag is not enough, and another workspace cannot redeem the permit.

## Proposed, not ready

- Daily digests and deadline extraction, because no model is configured.
- Opening one exact provider draft instead of the drafts folder.
- Newsletter unsubscribe. The links are untrusted and are not fetched.
- Read-later pause beyond the Later category.
- A SQL migration for durable rules. Rules currently evaluate the messages already stored for the workspace. `0002` was not added, so the live D1 schema stays `0001`.
