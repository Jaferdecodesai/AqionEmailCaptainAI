# Review of JobCaptain mailbox branch

Read-only check of `origin/cursor/jobcaptain-mailbox-drafts-d2e7` on 8 Nov 2026. The JobCaptain checkout stayed on `main`. Nothing was committed there.

Verified in that branch:

- `artifacts/api-server/src/lib/mailbox/mime.ts` builds an RFC 5322 message and a Gmail `drafts.create` body. It refuses to target a send URL in the provider class.
- Gmail scope there is `gmail.compose` only. That is narrower than EmailCaptain, which needs `gmail.modify` for headers, labels, and Trash.
- Outlook scopes match ours: `offline_access`, `User.Read`, `Mail.ReadWrite`, and the code rejects `/send` and `sendMail`.
- Token encryption is Node `aes-256-gcm` with a 32-byte `TOKEN_ENCRYPTION_KEY`. Missing or wrong-length keys refuse storage.
- Tests are mocked HTTP. No live success flag was treated as proof.

Reused in EmailCaptain: header newline stripping and 76-column base64 wrapping for attachments, implemented with Web APIs in `packages/domain/src/mime.ts`.

Not reused: Node/Postgres store, PDF-only CV attachment, `jobcaptain_` MIME boundary, portal pricing, and the scheduler-only Cloudflare worker. EmailCaptain keeps its own OAuth clients because the Gmail scope is broader.
