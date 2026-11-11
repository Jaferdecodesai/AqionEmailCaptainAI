# EmailCaptain

Self-service mailbox triage and provider-saved drafts. Repository name: `EmailCapainAI`.

The signed-in pages call the workspace API. Until sign-in, OAuth, and a model are configured, the UI shows that those are not configured and leaves mail, reminders, and drafts empty. It does not charge a card or send mail. Gmail and Outlook OAuth apps are not registered. Live provider tests stay closed.

```bash
pnpm install
pnpm test
pnpm --filter @emailcapain/web build
pnpm bundle
```

The previous embedded module is already serving https://emailcaptain.aqionlabs.workers.dev with sample rows. `deploy/PARENT-DEPLOY.md` explains how the parent replaces that same script with this bundle. This repository change does not deploy it.
