# Web app and branding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the EmailCaptain web UI on Cloudflare Static Assets, with a provisional neutral theme, a compact graffiti-inspired emblem, and honest states for every phase.

**Architecture:** Vite and React read copy and rules from `@emailcapain/domain`. The app renders metadata, plan text, and connection states. It does not claim a mailbox is connected, a bill was paid, or a draft was saved unless the API says so. Palette tokens are marked unreviewed. The emblem is provisional.

**Tech Stack:** React 19, Vite 7, TypeScript 5.9, Vitest, Testing Library, CSS variables.

**Future repository:** `EmailCapainAI` only. Do not edit JobCaptainAI.

**Depends on:** `packages/domain` from `docs/superpowers/plans/2026-11-08-cloudflare-backend.md`.

## Global Constraints

- UI product name is `EmailCaptain`. Do not display `EmailCapainAI` as the product name.
- `PALETTE_STATUS` is `unreviewed`. Do not use `#4f46e5`, `#673DE6`, `#8B5CF6`, or `#C6FF3D` as a brand lock.
- Import consent strings from `@emailcapain/domain`. Do not retype them.
- No button label is `Send`. The draft action is `Save in Gmail Drafts` or `Save in Outlook Drafts`.
- Hostinger copy is the domain constant `HOSTINGER_DEFERRED_COPY`.
- Charging banner is the domain constant `CHARGING_BANNER`. There is no pay button.
- OAuth buttons are disabled when the API reports `OAUTH_MODE=unconfigured`.
- A local draft warning uses `UNSAVED_DRAFT_WARNING` and the text lives in component state, not in a server body field.
- Suggestion and applied labels are different visible strings. Pending and scheduled reminders are different visible strings.
- Assistance renders `ASSISTANCE_OFF_COPY` while `AI_DRAFTS_ENABLED` is false.

---

### Task 1: Web scaffold, unreviewed tokens, and the provisional emblem

**Files:**
- Create: `apps/web/package.json`
- Create: `apps/web/index.html`
- Create: `apps/web/vite.config.ts`
- Create: `apps/web/src/styles.css`
- Create: `apps/web/src/brand/tokens.ts`
- Create: `apps/web/src/brand/GraffitiEmblem.tsx`
- Create: `apps/web/src/main.tsx`
- Test: `apps/web/test/emblem.test.tsx`

**Interfaces:**
- Consumes: `PRODUCT_NAME` from `@emailcapain/domain`
- Produces: `paletteStatus`, `GraffitiEmblem`

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GraffitiEmblem } from "../src/brand/GraffitiEmblem";
import { paletteStatus } from "../src/brand/tokens";

describe("provisional brand", () => {
  it("marks the palette unreviewed and the emblem provisional", () => {
    expect(paletteStatus).toBe("unreviewed");
    render(<GraffitiEmblem />);
    expect(screen.getByRole("img", { name: "Provisional emblem, pending visual review" })).toBeTruthy();
    expect(document.querySelector("[data-palette-status='unreviewed']")).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @emailcapain/web exec vitest run test/emblem.test.tsx`

Expected: FAIL with cannot find `GraffitiEmblem`.

- [ ] **Step 3: Write minimal implementation**

`apps/web/package.json`:

```json
{
  "name": "@emailcapain/web",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "test": "vitest run"
  },
  "dependencies": {
    "@emailcapain/domain": "workspace:*",
    "react": "19.1.0",
    "react-dom": "19.1.0"
  },
  "devDependencies": {
    "@testing-library/react": "^16.3.0",
    "@types/react": "^19.2.0",
    "@types/react-dom": "^19.2.0",
    "jsdom": "^26.1.0",
    "typescript": "~5.9.3",
    "vite": "^7.3.2",
    "vitest": "^3.2.4"
  }
}
```

`apps/web/src/brand/tokens.ts`:

```ts
export const paletteStatus = "unreviewed" as const;

export const provisionalTokens = {
  canvas: "#f7f7f5",
  surface: "#ffffff",
  text: "#1c1917",
  muted: "#57534e",
  line: "#e7e5e4",
  accent: "#44403c",
} as const;
```

`apps/web/src/styles.css` maps those keys to `--canvas`, `--surface`, `--text`, `--muted`, `--line`, and `--accent`. The file comment is `UNREVIEWED provisional neutral tokens. Not an approved brand palette.`

`apps/web/src/brand/GraffitiEmblem.tsx`:

```tsx
export function GraffitiEmblem(props: { size?: number }) {
  const size = props.size ?? 32;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label="Provisional emblem, pending visual review"
      data-palette-status="unreviewed"
    >
      <title>Provisional emblem, pending visual review</title>
      <rect x="1" y="1" width="30" height="30" rx="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M9 8h14M9 16h11M9 24h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" />
      <path d="M10 9h14M10 17h11M10 25h14" stroke="currentColor" strokeWidth="1" opacity="0.45" />
    </svg>
  );
}
```

`apps/web/src/main.tsx` renders the product name from `PRODUCT_NAME` and the emblem. `vite.config.ts` sets `test.environment` to `jsdom`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @emailcapain/web test`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat: add unreviewed EmailCaptain web shell and emblem"
```

---

### Task 2: Landing, billing, mailboxes, triage, drafts, and reminders

**Files:**
- Create: `apps/web/src/pages/LandingPage.tsx`
- Create: `apps/web/src/pages/BillingPage.tsx`
- Create: `apps/web/src/pages/MailboxesPage.tsx`
- Create: `apps/web/src/pages/TriagePage.tsx`
- Create: `apps/web/src/pages/DraftPage.tsx`
- Create: `apps/web/src/pages/RemindersPage.tsx`
- Create: `apps/web/src/pages/ConsentPage.tsx`
- Test: `apps/web/test/pages.test.tsx`

**Interfaces:**
- Consumes: `PRODUCT_NAME`, `CHARGING_BANNER`, `HOSTINGER_DEFERRED_COPY`, `OAUTH_UNCONFIGURED_COPY`, `GMAIL_SCOPE_EXPLANATION`, `OUTLOOK_SCOPE_EXPLANATION`, `BODY_PROCESSING_CONSENT`, `UNSAVED_DRAFT_WARNING`, `ASSISTANCE_OFF_COPY`, `ADMIN_CONSENT_COPY`
- Produces: page components that take the explicit props in the test

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  ADMIN_CONSENT_COPY,
  ASSISTANCE_OFF_COPY,
  BODY_PROCESSING_CONSENT,
  CHARGING_BANNER,
  GMAIL_SCOPE_EXPLANATION,
  HOSTINGER_DEFERRED_COPY,
  OAUTH_UNCONFIGURED_COPY,
  OUTLOOK_SCOPE_EXPLANATION,
  PRODUCT_NAME,
  UNSAVED_DRAFT_WARNING,
} from "@emailcapain/domain";
import { BillingPage } from "../src/pages/BillingPage";
import { ConsentPage } from "../src/pages/ConsentPage";
import { DraftPage } from "../src/pages/DraftPage";
import { LandingPage } from "../src/pages/LandingPage";
import { MailboxesPage } from "../src/pages/MailboxesPage";
import { RemindersPage } from "../src/pages/RemindersPage";
import { TriagePage } from "../src/pages/TriagePage";

describe("honest pages", () => {
  it("names EmailCaptain and shows the charging banner without a pay button", () => {
    render(<LandingPage />);
    expect(screen.getByRole("heading", { name: PRODUCT_NAME })).toBeTruthy();
    render(<BillingPage />);
    expect(screen.getByText(CHARGING_BANNER)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /pay|subscribe|charged/i })).toBeNull();
  });

  it("shows unconfigured providers, deferred Hostinger, and tenant-specific admin consent", () => {
    render(
      <MailboxesPage
        oauthMode="unconfigured"
        mailboxes={[
          { provider: "gmail", connectionState: "unconfigured", emailAddress: "" },
          { provider: "outlook", connectionState: "admin_consent_required", emailAddress: "a@contoso.com" },
          { provider: "hostinger", connectionState: "deferred", emailAddress: "" },
        ]}
      />,
    );
    expect(screen.getAllByText(OAUTH_UNCONFIGURED_COPY).length).toBeGreaterThan(0);
    expect(screen.getByText(HOSTINGER_DEFERRED_COPY)).toBeTruthy();
    expect(screen.getByText(ADMIN_CONSENT_COPY)).toBeTruthy();
    expect(screen.queryByText(/connected/i)).toBeNull();
  });

  it("separates suggestion from applied, and pending from scheduled", () => {
    render(
      <TriagePage
        messages={[
          { id: "1", subject: "Lease", labelState: "suggestion" },
          { id: "2", subject: "Invoice", labelState: "applied" },
        ]}
      />,
    );
    expect(screen.getByText("Suggestion")).toBeTruthy();
    expect(screen.getByText("Applied")).toBeTruthy();
    render(
      <RemindersPage
        reminders={[
          { id: "r1", note: "Call", status: "pending" },
          { id: "r2", note: "Pay", status: "scheduled", scheduledFor: "2026-11-09T09:00:00.000Z" },
        ]}
      />,
    );
    expect(screen.getByText("Pending")).toBeTruthy();
    expect(screen.getByText("Scheduled")).toBeTruthy();
  });

  it("keeps a local draft unsaved until the provider id exists", () => {
    const { rerender } = render(
      <DraftPage provider="gmail" assistanceEnabled={false} providerDraftId={null} bodyConsentGranted={false} />,
    );
    expect(screen.getByText(UNSAVED_DRAFT_WARNING)).toBeTruthy();
    expect(screen.getByText(ASSISTANCE_OFF_COPY)).toBeTruthy();
    expect(screen.getByText(BODY_PROCESSING_CONSENT)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save in Gmail Drafts" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    rerender(
      <DraftPage provider="gmail" assistanceEnabled={false} providerDraftId="draft-1" bodyConsentGranted={true} />,
    );
    expect(screen.getByText("Saved in Gmail Drafts")).toBeTruthy();
  });

  it("shows the Gmail and Outlook scope explanations from the domain package", () => {
    render(<ConsentPage />);
    expect(screen.getByText(GMAIL_SCOPE_EXPLANATION)).toBeTruthy();
    expect(screen.getByText(OUTLOOK_SCOPE_EXPLANATION)).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @emailcapain/web exec vitest run test/pages.test.tsx`

Expected: FAIL because the page modules are missing.

- [ ] **Step 3: Write minimal implementation**

Each page renders only the strings the test queries.

`BillingPage` renders `CHARGING_BANNER` and no button.

`MailboxesPage` renders `OAUTH_UNCONFIGURED_COPY` for every mailbox whose `connectionState` is `unconfigured`, `HOSTINGER_DEFERRED_COPY` for `hostinger`, and `ADMIN_CONSENT_COPY` for `admin_consent_required`. It renders the word `Connected` only when `connectionState` is `connected`.

`TriagePage` renders `Suggestion` or `Applied` from `labelState`.

`RemindersPage` renders `Pending` or `Scheduled` from `status`.

`DraftPage` renders `UNSAVED_DRAFT_WARNING` when `providerDraftId` is null. The save button name is `Save in Gmail Drafts` when `provider` is `gmail` and `Save in Outlook Drafts` when `provider` is `outlook`. The button is disabled when `bodyConsentGranted` is false or `providerDraftId` is null is wrong: the button is disabled until consent is granted, and after a successful save the button is replaced by `Saved in Gmail Drafts` or `Saved in Outlook Drafts` using the provider. There is no element named `Send`.

`ConsentPage` renders both scope explanations.

`LandingPage` renders an `h1` whose accessible name is `PRODUCT_NAME`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @emailcapain/web test`

Expected: PASS. The disabled save button is found with Testing Library even though it is disabled.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat: add honest EmailCaptain web states"
```

---

### Task 3: Static build for Workers assets

**Files:**
- Modify: `apps/web/package.json`
- Create: `apps/web/src/App.tsx`
- Test: `apps/web/test/build-output.test.ts`

**Interfaces:**
- Consumes: the pages from Task 2
- Produces: `apps/web/dist/index.html`

- [ ] **Step 1: Write the failing test**

```ts
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("static build", () => {
  it("builds an index that does not name a JobCaptain host", () => {
    execSync("pnpm build", { cwd: new URL("..", import.meta.url), stdio: "inherit" });
    const html = readFileSync(new URL("../dist/index.html", import.meta.url), "utf8");
    expect(html).toContain("EmailCaptain");
    expect(html.includes("hirerun.replit.app")).toBe(false);
    expect(html.includes("aqionlabs.ai")).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @emailcapain/web exec vitest run test/build-output.test.ts`

Expected: FAIL because `dist/index.html` does not exist before the build command inside the test, or the build script is missing. If the build script exists and succeeds, the assertion still fails when the HTML contains a forbidden host. The first run fails on a missing `App` export if `main.tsx` cannot compile.

- [ ] **Step 3: Write minimal implementation**

`apps/web/src/App.tsx` composes `LandingPage` only for the production bundle entry. `main.tsx` renders `App`. `index.html` contains `<title>EmailCaptain</title>` and no hostname. `vite.config.ts` sets `build.outDir` to `dist`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @emailcapain/web exec vitest run test/build-output.test.ts`

Expected: PASS, and `apps/web/dist/index.html` exists. Do not run `wrangler deploy`.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat: build EmailCaptain static assets"
```

---

## Plan self-check

- Brand is unreviewed and the emblem is provisional: Task 1.
- Billing, Hostinger, OAuth unconfigured, admin consent, labels, reminders, local versus provider draft, and scope copy: Task 2.
- Static asset output without a JobCaptain hostname: Task 3.
- No send button is an assertion in Task 2.
- The pages do not call Gmail, Outlook, or a billing API.

## Security and live-verification gates

- Web tests use Testing Library and do not open a mailbox.
- A connected badge is rendered only from the `connected` prop. The tests never pass that prop.
- Deploy of `apps/web/dist` waits for Cloudflare account auth in the backend plan's production blockers.
