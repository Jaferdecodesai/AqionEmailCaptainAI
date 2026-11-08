# Parent deploy instructions

The previous embedded module is already live at https://emailcaptain.aqionlabs.workers.dev. It returns `GET /api/health` 200 and `GET /api/session` 409 with sign-in unconfigured, and its page still renders fixed sample rows. This archive replaces that script. It is not uploaded from the repository.

Do not create another Worker, database, queue, workflow, or Durable Object namespace. Do not rename `MailboxLock` or `SyncWorkflow`. Do not call the Static Assets upload API.

## Already created, do not create again

Account `80114e86d2b31e6086ffa21c0ecda3ec`. Script name `emailcaptain`.

- D1 `emailcaptain-db` = `224e6913-2725-46cc-bd79-83a66d1b7b6b`. SQL migration `0001_init.sql` is already applied.
- Queue `emailcaptain-ingest` = `18e13e30be654e38bc42ed914a118020`. Consumer is installed: max batch 10, max retries 3.
- Workflow `emailcaptain-sync` is registered. Class name `SyncWorkflow`.
- Durable Object class `MailboxLock`. SQLite namespace `e3907757d30d4b25b35a66a808751173`. Migration tag `v1` is already applied.
- Cron `15 * * * *`.

A later class needs a new migration tag. `v1` must stay the applied tag. This bundle does not add `v2`.

## What this module contains

`dist/emailcaptain/worker/index.js` is one ES module. It serves the HTML, JavaScript, and CSS itself, and it serves `/api/*` with the Hono app. `/api/*` wins over the page shell. The page reads those routes. With auth and OAuth unconfigured it shows the config-required empty state instead of sample subjects.

Bindings in `wrangler.jsonc` match the live script:

- `DB` -> existing `emailcaptain-db`
- `INGEST` producer and consumer -> existing `emailcaptain-ingest`
- `MAILBOX_LOCK` -> existing `MailboxLock` namespace
- `SYNC_WORKFLOW` -> existing `emailcaptain-sync`
- Cron `15 * * * *`
- No `assets` binding

`AUTH_MODE`, `OAUTH_MODE`, and `AI_DRAFTS_ENABLED` stay unconfigured. Do not invent `TOKEN_ENCRYPTION_KEY` or mailbox secrets.

Workers Free accepts this script size. The bundle script refuses to finish if the gzipped module exceeds 3 MiB.
