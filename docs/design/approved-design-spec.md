# EmailCaptain approved design spec

> **Status:** Approved by Jafer for design and implementation planning: "I approve the Cloudflare-first EmailCaptain design with Gmail and Outlook provider-saved drafts."
>
> **This file is not application code.** It was written outside JobCaptainAI. Do not commit it to JobCaptainAI. Do not create the GitHub repository, deploy, or call a mailbox as part of adopting this spec.
>
> **Future repository name, exact spelling:** `EmailCapainAI`
>
> **Future path in that repository:** `docs/design/approved-design-spec.md`
>
> **Download path for the parent agent:** `/opt/cursor/artifacts/emailcapain/approved-design-spec.md`
>
> **Date:** 8 November 2026
>
> **Product display name:** `EmailCaptain`
>
> **Package scope:** `@emailcapain/*` (matches the repository spelling on purpose)

## 1. What this product is

EmailCaptain is a self-service web app and Android app for a customer who connects email accounts they themselves control. The customer triages important mail, marks junk in a reversible way, sets in-app reminders, and asks for a draft. The draft is saved in that mailbox's own Drafts folder at Gmail or Outlook. The customer reviews and sends it in Gmail or Outlook.

EmailCaptain is not JobCaptain. It does not apply for jobs, scrape boards, or send recruiter mail through Resend.

## 2. Approved defaults

These are the defaults to build. Each one is a named constant so a later change is a config change, not a redesign.

| Constant | Value | Meaning |
| --- | --- | --- |
| `PRODUCT_NAME` | `EmailCaptain` | UI and consent copy |
| `GITHUB_REPOSITORY_NAME` | `EmailCapainAI` | Future GitHub repo only |
| `DEPLOYMENT_TARGET` | `cloudflare` | Workers + Static Assets. No JobCaptain DNS edits |
| `PUBLIC_APP_ORIGIN` | empty string | No preview hostname until the Cloudflare account is authenticated |
| `CUSTOMERS_CONNECT` | `own_accounts_only` | The signed-in customer connects mailboxes they control |
| `SEND_IN` | `original_provider` | Review and send happen in Gmail or Outlook |
| `SEND_ENDPOINT` | absent | The API has no send route and no send function |
| `MVP_PROVIDERS` | `gmail`, `outlook` | Both are in the MVP |
| `HOSTINGER_STATE` | `deferred` | Data and UI exist. Connection does not start |
| `PLAN_ONE_PRICE_AED` | `50` | Proposed price for cap 1 |
| `PLAN_THREE_PRICE_AED` | `100` | Proposed price for cap 3 |
| `BILLING_PERIOD` | `unconfirmed` | Do not invent monthly or yearly |
| `BILLING_STATUS` | `charging_disabled` | No charge call, no paid badge |
| `DEFAULT_PLAN_INTENT` | `one` | New workspace cap is 1 |
| `DEFAULT_MAILBOX_CAP` | `1` | |
| `SELF_SERVE_CAP_CHANGES` | `false` | Selecting the 3-mailbox plan is refused while charging is off |
| `PERSIST_MESSAGE_BODIES` | `false` | No body column, no R2 object, no Workflow payload body |
| `PERSIST_ATTACHMENTS` | `false` | Same rule for attachment bytes |
| `STORED_METADATA_ALLOWLIST` | subject, from, to, cc, date, label ids, provider ids, size, hasAttachments | Headers and ids only |
| `STORE_SNIPPET` | `false` | A snippet is body-derived |
| `BODY_PROCESSING` | `transient_with_consent` | Memory only, after a stored consent record |
| `REMINDER_CHANNEL` | `in_app` | No reminder email |
| `GMAIL_MAIL_SCOPE` | `https://www.googleapis.com/auth/gmail.modify` | Restricted. Includes send ability at Google |
| `GMAIL_IDENTITY_SCOPES` | `openid`, `email`, `profile` | Account address only |
| `OUTLOOK_SCOPES` | `Mail.ReadWrite`, `offline_access`, `User.Read` | `Mail.Send` is absent |
| `OUTLOOK_AUTHORITY` | `common` | Personal and work can start. Admin consent is detected, not assumed |
| `AI_DRAFTS_ENABLED` | `false` | Assist button says assistance is off until a model vendor is configured |
| `AUTH_MODE` | `dev` in tests, `unconfigured` in production-shaped config | No fake public accounts |
| `OAUTH_MODE` | `unconfigured` until client ids exist | Connect does not redirect |
| `PALETTE_STATUS` | `unreviewed` | Neutral provisional tokens. Not a locked brand |
| `LIVE_PROVIDER_TESTS` | off unless `LIVE_PROVIDER_TESTS=1` and `DISPOSABLE_MAILBOX_APPROVED=1` | |
| `ANDROID_PACKAGE` | `ai.aqionlabs.emailcaptain` | Confirm before any Play upload |

## 3. Contradictions checked

Each row is a pair that looks like it conflicts. The resolution is what the code must do.

| Apparent conflict | Resolution in this spec | Class |
| --- | --- | --- |
| Gmail's `gmail.modify` scope can send, and the product must not send | Request that scope because Google has no drafts-only scope. Ship the consent sentence in section 6 verbatim. Do not register a send route. Tests fail if a path contains `send`. | Resolved. Public Google verification remains a production blocker |
| Provider-saved drafts need the body, and bodies must not be stored | The browser or app holds the draft text. One Worker request builds MIME or Graph JSON, calls the provider, writes metadata after a provider draft id returns, and drops the bytes. Cloudflare Workflow events must not contain a body field, because Workflows persist payloads. | Resolved |
| "AI email drafts" and `AI_DRAFTS_ENABLED=false` | The save-to-provider path works for text the customer typed. Assistance is a separate injected function, default off, with the button copy "Assistance is off". Tests cover the injected function. A live model is not required to build. | Resolved. Model vendor is a production blocker before assistance is turned on |
| Show AED 50 and AED 100, and do not charge | Show both prices, the words "Billing period: unconfirmed", and "Charging is off". No pay button. Cap stays 1 unless `SELF_SERVE_CAP_CHANGES=true`. | Resolved. Turning charging on is a production blocker |
| UI for every phase, including Hostinger and billing, without fake live claims | Hostinger renders "Not in this release" and the adapter returns `deferred`. Billing renders the disabled state. OAuth buttons stay disabled while client ids are empty, with the reason "Provider connection is not configured". A connected badge renders only from a stored connection row. | Resolved |
| Outlook work accounts need admin consent, and the app must not claim every tenant has granted it | Use the `common` authority. Classify only the error codes in section 7 as `admin_consent_required` for that tenant. Copy says the organization decides. | Resolved. App registration is a production blocker |
| In-app reminders and "client reminders" | `Reminder.channel` is only `in_app`. Pending has no `scheduledFor`. Scheduled has one. The scheduler never calls a mail API. | Resolved |
| Local drafts and no body persistence | A local draft is client memory. The server table accepts a row only when `location = 'provider'` and `provider_draft_id` is non-null, and the table has no body column. Leaving the screen drops an unsaved draft; the UI says so. | Resolved |
| Cloudflare deployment and no account auth yet | `wrangler dev` is the local path. `PUBLIC_APP_ORIGIN` is empty. The sample `database_id` is all zeros and is not a real database. Deploy commands in the plans are gated and must not be run until account auth. JobCaptain DNS is out of scope. | Resolved. Account auth is a production blocker |
| Repo spelling `EmailCapainAI` and product name EmailCaptain | Repository, npm scope, and Worker name use `emailcapain`. The UI says EmailCaptain. Do not "fix" the repository spelling. | Resolved unless review wants the typo in the UI |
| Metadata minimum and a usable triage list | Persist the allowlist in section 2. Do not persist snippet, body, or attachment bytes. Opening a message fetches the body after consent and does not write it. | Resolved. Tightening the allowlist later is a config change |
| Android Studio project and Expo | Commit the `android/` tree that `expo prebuild` generates. Do not gitignore it. Verify `assembleDebug` produces an APK. Release signing is separate and is not part of the debug gate. | Resolved. JDK 17 and Android SDK are execution prerequisites for that task |
| Multi-tenant isolation and self-service | A workspace has one owner: the signed-in customer. Mailbox rows belong to that workspace. There is no staff role that connects someone else's mailbox. | Resolved |

No coding blocker remains inside this spec. The production blockers in section 10 stop a public launch. They do not stop writing the gated software after this spec is reviewed.

## 4. Actors and tenancy

- One customer signs in and owns one workspace.
- The customer connects up to `mailbox_cap` mailboxes they control.
- Every mailbox query filters by `workspace_id` from the session. An id from another workspace returns 404.
- Disconnect deletes the encrypted refresh token and stops watches for that mailbox. It does not delete mail at the provider.
- Account deletion deletes the workspace rows, tokens, and consent records. It does not delete the customer's mail at Google or Microsoft.

Production-shaped config uses `AUTH_MODE=unconfigured`, which refuses to create a session and tells the UI "Sign-in is not configured." Tests use `AUTH_MODE=dev`, which sets an httpOnly session cookie for a workspace created in the test. Dev mode refuses to boot when `ENVIRONMENT=production`.

## 5. Repository tree

The future `EmailCapainAI` repository:

```text
EmailCapainAI/
  package.json
  pnpm-workspace.yaml
  pnpm-lock.yaml
  tsconfig.base.json
  vitest.workspace.ts
  wrangler.jsonc
  README.md
  docs/design/approved-design-spec.md
  docs/superpowers/plans/2026-11-08-cloudflare-backend.md
  docs/superpowers/plans/2026-11-08-web-branding.md
  docs/superpowers/plans/2026-11-08-expo-android.md
  packages/domain/
    package.json
    tsconfig.json
    src/constants.ts
    src/states.ts
    src/consentCopy.ts
    src/billing.ts
    src/metadata.ts
    src/mime.ts
    src/outlookDraft.ts
    src/oauth.ts
    src/outlookErrors.ts
    src/reminders.ts
    src/routes.ts
    src/index.ts
    test/constants.test.ts
    test/states.test.ts
    test/consentCopy.test.ts
    test/billing.test.ts
    test/metadata.test.ts
    test/mime.test.ts
    test/outlookDraft.test.ts
    test/oauth.test.ts
    test/outlookErrors.test.ts
    test/reminders.test.ts
    test/routes.test.ts
  workers/api/
    package.json
    tsconfig.json
    vitest.config.ts
    migrations/0001_init.sql
    src/env.ts
    src/index.ts
    src/db/schema.ts
    src/db/client.ts
    src/crypto/tokens.ts
    src/auth/session.ts
    src/oauth/transactions.ts
    src/oauth/gmail.ts
    src/oauth/outlook.ts
    src/providers/types.ts
    src/providers/gmail.ts
    src/providers/outlook.ts
    src/providers/hostinger.ts
    src/providers/registry.ts
    src/http/app.ts
    src/http/routes.ts
    src/drafts/saveDraft.ts
    src/junk/trash.ts
    src/sync/cursors.ts
    src/sync/dedupe.ts
    src/reminders/store.ts
    src/audit/log.ts
    src/billing/profile.ts
    src/renewal/schedule.ts
    test/app.test.ts
    test/tokens.test.ts
    test/saveDraft.test.ts
    test/trash.test.ts
    test/dedupe.test.ts
    test/session.test.ts
    test/live/gmail.live.test.ts
    test/live/outlook.live.test.ts
  apps/web/
    package.json
    tsconfig.json
    vite.config.ts
    index.html
    src/main.tsx
    src/styles.css
    src/brand/tokens.ts
    src/brand/GraffitiEmblem.tsx
    src/pages/LandingPage.tsx
    src/pages/BillingPage.tsx
    src/pages/MailboxesPage.tsx
    src/pages/TriagePage.tsx
    src/pages/DraftPage.tsx
    src/pages/RemindersPage.tsx
    src/pages/ConsentPage.tsx
    src/copy.ts
    test/pages.test.tsx
  apps/mobile/
    package.json
    app.json
    tsconfig.json
    app/_layout.tsx
    app/index.tsx
    app/billing.tsx
    app/mailboxes.tsx
    app/triage.tsx
    app/draft.tsx
    app/reminders.tsx
    src/brand/GraffitiEmblem.tsx
    src/session/storage.ts
    test/copy.test.ts
    test/sessionStorage.test.ts
    android/   # committed after prebuild, see the Android plan
```

JobCaptain paths (`artifacts/hirerun`, `artifacts/jobcaptain-mobile`, `artifacts/api-server`) are not part of this tree and must not be edited.

## 6. Consent copy, verbatim

Tests compare these strings exactly.

**Gmail scope explanation** (`GMAIL_SCOPE_EXPLANATION`):

```text
EmailCaptain asks Google for the gmail.modify permission. Google's permission includes the ability to read, change, and send mail. EmailCaptain uses it to read headers, move junk to Trash, apply a label you confirm, and save a draft in your Gmail Drafts folder. EmailCaptain has no send action. You review and send the draft yourself in Gmail. Google's screen can still say the app can send mail, because Google does not offer a drafts-only permission.
```

**Outlook scope explanation** (`OUTLOOK_SCOPE_EXPLANATION`):

```text
EmailCaptain asks Microsoft for Mail.ReadWrite, plus offline access and your account address. Mail.ReadWrite can change mail and create drafts. EmailCaptain does not request Mail.Send. EmailCaptain saves a draft in your Outlook Drafts folder. You review and send it yourself in Outlook. If this is a work or school mailbox, your organization may have to approve the app for your tenant. EmailCaptain does not claim that approval has already been granted.
```

**Body-processing consent** (`BODY_PROCESSING_CONSENT`):

```text
EmailCaptain can show headers without reading message content. If you allow content processing, EmailCaptain reads the message in memory, may send draft text to your email provider so it can be stored in Drafts, and then discards the content. EmailCaptain does not store the message body or attachments. You can refuse and keep using headers only.
```

**Unsaved local draft** (`UNSAVED_DRAFT_WARNING`):

```text
This draft is only on this screen until EmailCaptain saves it in your email provider. Leaving now discards it here. EmailCaptain does not keep a copy.
```

**Charging banner** (`CHARGING_BANNER`):

```text
AED 50 for one mailbox. AED 100 for three mailboxes. Billing period: unconfirmed. Charging is off.
```

**Hostinger row** (`HOSTINGER_DEFERRED_COPY`):

```text
Hostinger is not available in this release.
```

**OAuth unconfigured** (`OAUTH_UNCONFIGURED_COPY`):

```text
Provider connection is not configured.
```

**Assistance off** (`ASSISTANCE_OFF_COPY`):

```text
Assistance is off.
```

**Admin consent, single tenant** (`ADMIN_CONSENT_COPY`):

```text
Your organization has not approved EmailCaptain for this mailbox. Approval is your organization's decision. EmailCaptain does not treat this as approval for every organization.
```

## 7. Provider behavior

### Gmail

- Authorization code with PKCE (`S256`) and a single-use `state` bound to the workspace.
- Scopes are exactly the identity scopes plus `gmail.modify`. Do not request `https://mail.google.com/`.
- Draft create: RFC 2822 MIME, then base64url in `message.raw`, `POST /gmail/v1/users/me/drafts`. Attachments are MIME parts. Do not call `drafts.send` or `messages.send`.
- Trash: modify labels to add `TRASH`. Undo restores the previous label ids stored in `junk_actions`.
- Apply label: only after the UI state is `suggestion` and the customer confirms. Confirmation writes `applied`.
- Sync: store `historyId`. `users.watch` renewal is a Cron Trigger at least daily. An HTTP 404 from `history.list` clears the cursor and runs a metadata-only full list.
- Push: accept a Pub/Sub POST only after the injected JWT check succeeds. Dedupe on the Pub/Sub `messageId`.

### Outlook

- Authority `https://login.microsoftonline.com/common/oauth2/v2.0/authorize`.
- Scopes listed in section 2. The scope string must not contain `Mail.Send`.
- Reply draft: `POST /me/messages/{id}/createReply`. New draft: `POST /me/messages` with `isDraft` behavior via the draft contract in `outlookDraft.ts`. File attachments use the draft's attachments collection after the draft id exists. Do not call `sendMail` or `messages/{id}/send`.
- Admin-consent detection, and only this detection:

```text
error is access_denied or consent_required
AND
error_description contains AADSTS65001 or AADSTS90094 or the phrase "admin consent" or "Admin consent"
```

Any other denial is `reconnect_required` or `not_connected`. Do not map every `consent_required` to admin consent.

- Delta: store `@odata.deltaLink` per folder. `410` or error code `SyncStateNotFound` clears it.
- Subscriptions: renew before 7 days. Do not request resource data in the notification, so the lifetime stays the longer window. `clientState` is a random 32-byte secret compared in constant time. Lifecycle notifications `reauthorizationRequired` and `missed` set `reconnect_required` or enqueue a metadata sync. They do not send mail.

### Hostinger

`startHostinger()` returns `{ state: "deferred", message: HOSTINGER_DEFERRED_COPY }` and performs no network call. The provider enum still includes `hostinger` so the row can render.

## 8. Persistence rules

D1 tables store workspace, user, mailbox account, encrypted refresh token, cursors, message metadata, label state, junk actions, provider draft metadata, reminders, consent records, billing profile, oauth transactions, notification receipts, and audit events.

Forbidden columns, rejected by a schema test: `body`, `snippet`, `html`, `text_body`, `attachment_bytes`, `raw_mime`, `refresh_token` (plaintext). The encrypted column is named `refresh_token_ciphertext`.

Audit events store action name, workspace id, mailbox id, provider ids, result, and time. They do not store bodies, tokens, or authorization codes.

Idempotency: `draft_saves` unique on `(workspace_id, idempotency_key)` maps to `provider_draft_id`. A replay returns the same metadata and does not call the provider again.

## 9. Interfaces the three plans share

The domain package owns these exports. The Worker, web app, and mobile app import them. They do not redeclare the strings.

```ts
export const PRODUCT_NAME: "EmailCaptain";
export const GITHUB_REPOSITORY_NAME: "EmailCapainAI";

export type ProviderId = "gmail" | "outlook" | "hostinger";
export type ConnectionState =
  | "unconfigured"
  | "not_connected"
  | "consent_required"
  | "admin_consent_required"
  | "connected"
  | "reconnect_required"
  | "deferred";
export type PlanIntent = "one" | "three";
export type LabelState = "suggestion" | "applied";
export type DraftLocation = "local" | "provider";
export type ReminderStatus = "pending" | "scheduled" | "completed" | "cancelled";

export function mailboxCap(planIntent: PlanIntent): 1 | 3;
export function selectPlanIntent(input: {
  requested: PlanIntent;
  selfServeCapChanges: boolean;
}):
  | { planIntent: PlanIntent; billingStatus: "charging_disabled"; billingPeriod: "unconfirmed"; cap: 1 | 3 }
  | { error: "charging_disabled" };

export function assertCanConnect(input: {
  cap: number;
  connectedCount: number;
}): { ok: true } | { ok: false; reason: "cap_reached" };

export function encodeBase64Url(bytes: Uint8Array): string;
export function buildGmailDraftRaw(input: {
  from: string;
  to: string[];
  subject: string;
  text: string;
  attachments: { filename: string; contentType: string; bytes: Uint8Array }[];
}): { raw: string; mime: Uint8Array };

export function outlookRequestedScopes(): readonly string[];
export function classifyOutlookOAuthError(input: {
  error: string | null;
  errorDescription: string | null;
}): "admin_consent_required" | "reconnect_required" | "not_connected";

export function assertMetadataRow(row: Record<string, unknown>): void;
export function reminderTransition(input: {
  status: ReminderStatus;
  scheduledFor: string | null;
}): ReminderStatus;

export const API_ROUTES: readonly { method: string; path: string }[];
```

`API_ROUTES` is the closed list in the backend plan. A test fails if any path or method name matches `/send/i`.

## 10. Production blockers

These stop a public launch. They do not stop implementation of the gated software.

1. Google Cloud OAuth client, consent screen, homepage, privacy policy, and restricted-scope verification. Server transit of Gmail data requires Google's security assessment before public use.
2. Microsoft Entra app registration, redirect URIs, and publisher verification. Work-tenant admin consent is per tenant when the error in section 7 appears.
3. Written approval of a disposable mailbox before `test:live`. No Jafer mailbox and no customer mailbox.
4. Cloudflare account authentication, a real D1 id, secrets, and a new hostname. Do not change JobCaptain DNS records.
5. A production identity provider. Dev cookies are not public sign-in.
6. A confirmed billing period and a charging integration before any money is taken or before `SELF_SERVE_CAP_CHANGES` is turned on.
7. Visual review of the emblem and palette before either is called final.
8. Confirmation of `ai.aqionlabs.emailcaptain` before the first Play upload, plus a release keystore stored outside git.
9. Legal entity named on the OAuth consent screens.
10. A model vendor and a disclosed sub-processor before `AI_DRAFTS_ENABLED` is turned on.

## 11. Coding blockers

None, once this spec has been reviewed. Implementation uses the defaults in section 2 when a production blocker is still open, and the UI says the feature is unconfigured, deferred, or charging is off.

## 12. Execution prerequisites

These are tools for later implementation tasks, not missing product decisions.

- Node.js 24 and pnpm 10
- Vitest for unit tests
- Wrangler for `wrangler dev` only, until blocker 4 clears
- JDK 17 and Android SDK for the APK task in the Android plan
- A disposable Gmail account and a disposable Outlook account, approved in writing, before live tests

## 13. Security gates every plan must keep

- PKCE `S256`, single-use `state`, 10-minute oauth transaction expiry.
- Refresh tokens encrypted with AES-GCM. The data key is the Worker secret `TOKEN_ENCRYPTION_KEY`. Tests use a fixed 32-byte key and assert the ciphertext differs from the plaintext.
- No provider refresh token in the browser, in AsyncStorage, or in Expo SecureStore. The device stores the EmailCaptain session only.
- Mail content is untrusted. The assistance prompt builder puts the body in the user message between the delimiters `--- untrusted message ---`, never in the system string.
- Webhook authenticity before any sync write.
- Constant-time compare for `state` and Graph `clientState`.
- Rate limit on connect and draft save.
- Logs store method, path, status, and workspace id. A redaction test fails if a logger spy sees `Bearer`, `refresh_token`, `code_verifier`, or the fixture body.
- Account delete removes ciphertext and metadata for that workspace.

## 14. Test commands

From the future repository root:

```bash
pnpm install
pnpm --filter @emailcapain/domain test
pnpm --filter @emailcapain/api test
pnpm --filter @emailcapain/web test
pnpm --filter @emailcapain/mobile test
pnpm test
```

`pnpm test` must pass with no network and with `LIVE_PROVIDER_TESTS` unset.

Live tests, only after disposable-account approval:

```bash
LIVE_PROVIDER_TESTS=1 DISPOSABLE_MAILBOX_APPROVED=1 pnpm --filter @emailcapain/api test:live
```

Without both variables set to `1`, `test:live` exits 0 after printing `live provider tests skipped` and must not open a socket. The live files call `assertLiveGate()` first.

Android binary, after the mobile plan's prebuild task:

```bash
cd apps/mobile
pnpm exec expo prebuild -p android
cd android
./gradlew assembleDebug
test -f app/build/outputs/apk/debug/app-debug.apk
```

## 15. Plans

| Subsystem | Future path | Download path |
| --- | --- | --- |
| Cloudflare backend and provider workflows | `docs/superpowers/plans/2026-11-08-cloudflare-backend.md` | `/opt/cursor/artifacts/emailcapain/plans/2026-11-08-cloudflare-backend.md` |
| Web and branding | `docs/superpowers/plans/2026-11-08-web-branding.md` | `/opt/cursor/artifacts/emailcapain/plans/2026-11-08-web-branding.md` |
| Expo and Android | `docs/superpowers/plans/2026-11-08-expo-android.md` | `/opt/cursor/artifacts/emailcapain/plans/2026-11-08-expo-android.md` |

Implement the backend plan through the domain package before the web and Android plans import it. Web and Android can then proceed in parallel. Do not implement them inside JobCaptainAI.

## 16. Out of scope for the build that follows this spec

- Creating the GitHub repository
- `wrangler deploy` and DNS changes
- Live Gmail, Outlook, or Hostinger calls
- Charging a card
- Turning on model assistance
- A finished logo or a locked palette
- iOS App Store submission
- Editing JobCaptainAI
