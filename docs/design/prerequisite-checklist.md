# EmailCaptain prerequisite checklist

Date: 8 November 2026. Planning only. No repository, deploy, or mailbox call was made.

## Coding can start after spec review

No product contradiction remains under the defaults in `approved-design-spec.md`. The build uses those defaults while the production items below are open. The UI must say when a feature is unconfigured, deferred, or not charged.

## Execution prerequisites for the plans

- [ ] Node.js 24 and pnpm 10 on the implementation machine
- [ ] Work happens in a new checkout named `EmailCapainAI`, not in JobCaptainAI
- [ ] JDK 17 and Android SDK before the `assembleDebug` task
- [ ] `pnpm test` passes with `LIVE_PROVIDER_TESTS` unset

## Production blockers, not coding blockers

- [ ] Google OAuth client, consent screen, privacy policy, restricted-scope verification, and the security assessment required because mail transits the server
- [ ] Microsoft Entra app, redirect URIs, and publisher verification. Admin consent is detected per tenant. It is not pre-granted
- [ ] Written approval of a disposable Gmail account and a disposable Outlook account before `test:live`
- [ ] Cloudflare account auth, a real D1 id, Worker secrets, and a new hostname. JobCaptain DNS stays unchanged
- [ ] Production identity provider. Dev cookies are not public sign-in
- [ ] Billing period confirmed, and a charging integration, before any charge or before `SELF_SERVE_CAP_CHANGES=true`
- [ ] Visual review of the provisional emblem and the unreviewed neutral palette
- [ ] Confirm `ai.aqionlabs.emailcaptain` before the first Play upload. Keep the release keystore out of git
- [ ] Legal entity on the OAuth consent screens
- [ ] Model vendor and sub-processor disclosure before `AI_DRAFTS_ENABLED=true`

## Explicit defaults that are still choices

These are already decided for the build. Change them only by editing the spec.

- [ ] UI name `EmailCaptain`; repository name `EmailCapainAI`
- [ ] Stored metadata is subject, participants, date, labels, ids, size, and `hasAttachments`. Bodies, snippets, and attachment bytes are not stored
- [ ] Unsaved draft text stays in client memory and is discarded on leave
- [ ] New workspace cap is 1. The three-mailbox price is visible and not self-serve while charging is off
- [ ] Gmail scope is `gmail.modify` plus openid, email, and profile. Consent copy states that Google’s permission can send
- [ ] Outlook uses `common`, `Mail.ReadWrite`, and no `Mail.Send`
- [ ] Hostinger is rendered and returns deferred
- [ ] Reminders are in-app only
- [ ] Provisional palette is neutral stone, not the unapproved indigo set
