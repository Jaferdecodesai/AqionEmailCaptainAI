# Expo and Android Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an Android Studio-ready Expo app for EmailCaptain that shows the same honest states as the web app, stores only the EmailCaptain session, and produces a debug APK.

**Architecture:** Expo SDK 58 and React Native 0.88, matching the toolchain already proven in this team's November 2026 mobile work, in a new app with package `ai.aqionlabs.emailcaptain`. Screens import copy from `@emailcapain/domain`. `expo prebuild` writes `android/`, and that directory is committed. `./gradlew assembleDebug` is the binary gate. Provider refresh tokens are not stored on the device.

**Tech Stack:** Expo SDK 58, React Native 0.88.1, React 19.3.0, TypeScript, Vitest, expo-secure-store, JDK 17, Android SDK.

**Future repository:** `EmailCapainAI` only. Do not edit `artifacts/jobcaptain-mobile` or its package id `ai.aqionlabs.jobcaptain`.

**Depends on:** `packages/domain` from the Cloudflare backend plan.

## Global Constraints

- `android.package` and `ios.bundleIdentifier` are `ai.aqionlabs.emailcaptain` until a store decision changes them.
- App display name is `EmailCaptain`.
- Commit `android/` after prebuild. Gitignore keystores, `local.properties`, and `*.jks`. Do not gitignore the Android Studio project.
- `allowBackup` is false. Block camera, microphone, location, contacts, and overlay permissions.
- SecureStore keys may be `emailcaptain.session`. A test fails if the key contains `refresh` or `gmail` or `outlook`.
- No control is labeled `Send`.
- The same domain strings used by the web plan are imported, not retyped.
- Do not run a live mailbox call from the app.
- Do not run this plan's Gradle task until JDK 17 and the Android SDK are installed. That is an execution prerequisite, not a product decision.

---

### Task 1: Expo app config and session key guard

**Files:**
- Create: `apps/mobile/package.json`
- Create: `apps/mobile/app.json`
- Create: `apps/mobile/src/session/storage.ts`
- Create: `apps/mobile/.gitignore`
- Test: `apps/mobile/test/appConfig.test.ts`
- Test: `apps/mobile/test/sessionStorage.test.ts`

**Interfaces:**
- Consumes: nothing from the network
- Produces: `SESSION_KEY`, `saveSession(storage, token)`, `loadSession(storage)`

- [ ] **Step 1: Write the failing test**

```ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("expo config", () => {
  const config = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8")).expo;

  it("uses a new package id and blocks extra permissions", () => {
    expect(config.name).toBe("EmailCaptain");
    expect(config.android.package).toBe("ai.aqionlabs.emailcaptain");
    expect(config.android.package).not.toBe("ai.aqionlabs.jobcaptain");
    expect(config.android.allowBackup).toBe(false);
    expect(config.android.blockedPermissions).toEqual([
      "android.permission.ACCESS_COARSE_LOCATION",
      "android.permission.ACCESS_FINE_LOCATION",
      "android.permission.ACCESS_BACKGROUND_LOCATION",
      "android.permission.CAMERA",
      "android.permission.RECORD_AUDIO",
      "android.permission.READ_CONTACTS",
      "android.permission.SYSTEM_ALERT_WINDOW",
    ]);
  });
});
```

```ts
import { describe, expect, it } from "vitest";
import { SESSION_KEY, saveSession } from "../src/session/storage";

describe("device session", () => {
  it("stores only the EmailCaptain session key", async () => {
    const saved = new Map<string, string>();
    await saveSession(
      {
        setItem: async (key: string, value: string) => {
          saved.set(key, value);
        },
      },
      "session-token",
    );
    expect(SESSION_KEY).toBe("emailcaptain.session");
    expect([...saved.keys()]).toEqual(["emailcaptain.session"]);
    expect(SESSION_KEY.toLowerCase()).not.toMatch(/refresh|gmail|outlook/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @emailcapain/mobile exec vitest run test/appConfig.test.ts test/sessionStorage.test.ts`

Expected: FAIL because `app.json` and `storage.ts` are missing.

- [ ] **Step 3: Write minimal implementation**

`apps/mobile/package.json` name is `@emailcapain/mobile`. Dependencies:

```json
{
  "name": "@emailcapain/mobile",
  "private": true,
  "version": "0.0.0",
  "main": "expo-router/entry",
  "scripts": { "test": "vitest run" },
  "dependencies": {
    "@emailcapain/domain": "workspace:*",
    "expo": "~58.0.16",
    "expo-router": "~58.0.24",
    "expo-secure-store": "~58.0.2",
    "react": "19.3.0",
    "react-native": "0.88.1"
  },
  "devDependencies": {
    "typescript": "~5.9.3",
    "vitest": "^3.2.4"
  }
}
```

`apps/mobile/app.json` sets `name` to `EmailCaptain`, `slug` to `emailcaptain`, `scheme` to `emailcaptain`, `android.package` to `ai.aqionlabs.emailcaptain`, `android.allowBackup` to false, and `blockedPermissions` to the seven permissions in the test. `ios.bundleIdentifier` is the same package id. `userInterfaceStyle` is `automatic`.

`apps/mobile/src/session/storage.ts`:

```ts
export const SESSION_KEY = "emailcaptain.session";

export async function saveSession(
  storage: { setItem(key: string, value: string): Promise<void> },
  sessionToken: string,
): Promise<void> {
  await storage.setItem(SESSION_KEY, sessionToken);
}

export async function loadSession(
  storage: { getItem(key: string): Promise<string | null> },
): Promise<string | null> {
  return storage.getItem(SESSION_KEY);
}
```

`apps/mobile/.gitignore` contains `*.jks`, `*.keystore`, `android/local.properties`, and `.env`. It does not contain a line that is only `android/`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @emailcapain/mobile test`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/package.json apps/mobile/app.json apps/mobile/src/session/storage.ts apps/mobile/.gitignore apps/mobile/test
git commit -m "feat: add EmailCaptain Android app identity"
```

---

### Task 2: Honest mobile screens

**Files:**
- Create: `apps/mobile/app/_layout.tsx`
- Create: `apps/mobile/app/index.tsx`
- Create: `apps/mobile/app/billing.tsx`
- Create: `apps/mobile/app/mailboxes.tsx`
- Create: `apps/mobile/app/draft.tsx`
- Create: `apps/mobile/app/reminders.tsx`
- Create: `apps/mobile/src/brand/GraffitiEmblem.tsx`
- Create: `apps/mobile/src/screens/model.ts`
- Test: `apps/mobile/test/screens.test.ts`

**Interfaces:**
- Consumes: domain copy constants
- Produces: `billingLines()`, `mailboxLines(input)`, `draftLines(input)`, `reminderLines(input)`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import {
  ASSISTANCE_OFF_COPY,
  CHARGING_BANNER,
  HOSTINGER_DEFERRED_COPY,
  OAUTH_UNCONFIGURED_COPY,
  UNSAVED_DRAFT_WARNING,
} from "@emailcapain/domain";
import { billingLines, draftLines, mailboxLines, reminderLines } from "../src/screens/model";

describe("mobile screen model", () => {
  it("shows the charging banner and no pay action", () => {
    expect(billingLines()).toContain(CHARGING_BANNER);
    expect(billingLines().join(" ").toLowerCase()).not.toMatch(/pay now|subscribed/);
  });

  it("shows deferred Hostinger and unconfigured OAuth without a connected claim", () => {
    const lines = mailboxLines({ oauthMode: "unconfigured", hostinger: "deferred" });
    expect(lines).toContain(OAUTH_UNCONFIGURED_COPY);
    expect(lines).toContain(HOSTINGER_DEFERRED_COPY);
    expect(lines).not.toContain("Connected");
  });

  it("separates an unsaved draft from a provider draft and keeps assistance off", () => {
    expect(draftLines({ providerDraftId: null, assistanceEnabled: false })).toContain(UNSAVED_DRAFT_WARNING);
    expect(draftLines({ providerDraftId: null, assistanceEnabled: false })).toContain(ASSISTANCE_OFF_COPY);
    expect(draftLines({ providerDraftId: "draft-1", assistanceEnabled: false })).toContain("Saved in the provider Drafts folder");
    expect(draftLines({ providerDraftId: null, assistanceEnabled: false }).join(" ")).not.toMatch(/\bSend\b/);
  });

  it("separates pending and scheduled reminders", () => {
    expect(reminderLines([{ status: "pending" }, { status: "scheduled" }])).toEqual(["Pending", "Scheduled"]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @emailcapain/mobile exec vitest run test/screens.test.ts`

Expected: FAIL with missing `../src/screens/model`.

- [ ] **Step 3: Write minimal implementation**

`apps/mobile/src/screens/model.ts` returns the arrays the test expects, importing the four copy constants from `@emailcapain/domain`. `draftLines` pushes `Saved in the provider Drafts folder` only when `providerDraftId` is a non-null string. It never pushes `Send`.

`reminderLines` maps `pending` to `Pending` and `scheduled` to `Scheduled`.

The route files render those lines in `Text` nodes. `GraffitiEmblem.tsx` is the same SVG as `apps/web/src/brand/GraffitiEmblem.tsx`, including `data-palette-status="unreviewed"` and the accessible name `Provisional emblem, pending visual review`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @emailcapain/mobile test`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile
git commit -m "feat: add honest EmailCaptain mobile screen states"
```

---

### Task 3: Android Studio project and debug APK

**Files:**
- Create: `apps/mobile/android/` by prebuild
- Modify: `apps/mobile/.gitignore` only if prebuild adds secret paths
- Test: the APK file produced by Gradle

**Interfaces:**
- Consumes: `app.json` package id from Task 1
- Produces: `apps/mobile/android/` and `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`

- [ ] **Step 1: Write the failing check**

This gate is a command, not a Vitest mock of an APK. From a clean tree the APK path is absent.

Run: `test -f apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`

Expected: FAIL with a missing file. Also expect `apps/mobile/android/` to be absent before prebuild.

- [ ] **Step 2: Generate the Android Studio project**

Run:

```bash
cd apps/mobile
pnpm exec expo prebuild -p android --no-install
```

Expected: `apps/mobile/android/settings.gradle` and `apps/mobile/android/app/build.gradle` exist. `android/app/build.gradle` contains `applicationId "ai.aqionlabs.emailcaptain"`.

Open `apps/mobile/android` in Android Studio and confirm Gradle sync uses that application id. The command-line check is:

```bash
grep -R "ai.aqionlabs.emailcaptain" apps/mobile/android/app/build.gradle
```

Expected: one matching `applicationId` line. It must not contain `ai.aqionlabs.jobcaptain`.

- [ ] **Step 3: Build the debug APK**

Requires JDK 17 and an Android SDK. Run:

```bash
cd apps/mobile/android
./gradlew assembleDebug --no-daemon
```

Expected: `BUILD SUCCESSFUL` and the file `app/build/outputs/apk/debug/app-debug.apk`.

Then:

```bash
test -f apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

Expected: exit 0.

- [ ] **Step 4: Confirm secrets are not committed**

Run:

```bash
git check-ignore -v apps/mobile/android/local.properties apps/mobile/*.jks || true
git status --short apps/mobile/android | head
```

Expected: `local.properties` is ignored when it exists. No `*.jks` file is staged. The `android/` project files are visible to git.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/android apps/mobile/.gitignore
git commit -m "feat: add the EmailCaptain Android Studio project"
```

Do not commit the APK. Add `apps/mobile/android/**/build/` and `*.apk` to `.gitignore` before this commit if prebuild did not already ignore build outputs.

---

## Plan self-check

- New package id and blocked permissions: Task 1.
- Session key cannot hold a provider refresh token: Task 1.
- Honest billing, Hostinger, OAuth, draft, and reminder lines: Task 2.
- Emblem matches the web provisional emblem: Task 2.
- Android Studio project and `assembleDebug`: Task 3.
- No mailbox call and no Play upload are present.

## Security and live-verification gates

- Vitest tasks do not start Expo Go and do not call a provider.
- The APK gate proves the native project builds. It does not prove OAuth. OAuth stays unconfigured until the production blockers in the spec are cleared.
- Release signing and Play upload stay blocked until the application id is confirmed.
