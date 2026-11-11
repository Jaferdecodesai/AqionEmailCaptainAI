import { Hono } from "hono";
import {
  API_ROUTES,
  ASSISTANCE_OFF_COPY,
  CHARGING_BANNER,
  PRODUCT_NAME,
  SIGN_IN_UNCONFIGURED_COPY,
  assertNoSendRoute,
  clientDataMatches,
  credentialNotice,
  assignPlan,
  selectPlanIntent,
} from "@emailcapain/domain";
import type { FetchLike } from "../providers/guard";
import type { AppEnv } from "./env";
import { createMemoryStore, type WorkspaceStore } from "./store";
import { registerWorkspaceRoutes, type ExchangeCode, type ExchangeRefresh } from "./workspaceRoutes";
import type { IngestJob } from "@emailcapain/domain";

export type { AppEnv } from "./env";

export type MailboxRow = { id: string; workspaceId: string };

export function createApp(input: {
  env: AppEnv;
  sessionWorkspaceId?: string;
  mailboxes?: MailboxRow[];
  store?: WorkspaceStore;
  fetchImpl?: FetchLike;
  tokenKey?: Uint8Array;
  now?: () => string;
  exchangeCode?: ExchangeCode;
  exchangeRefresh?: ExchangeRefresh;
  verifyGmailHook?: (request: Request) => Promise<boolean> | boolean;
  verifyOutlookHook?: (request: Request) => Promise<boolean> | boolean;
  ingest?: { send(job: IngestJob): Promise<void> };
  rateHits?: Map<string, number[]>;
  imapSession?: import("../providers/imapWire").ImapSession;
  driveAccessToken?: string;
}): Hono {
  assertNoSendRoute(API_ROUTES);
  const app = new Hono();
  const fetchImpl = input.fetchImpl ?? ((url: string, init?: RequestInit) => fetch(url, init));
  const store = input.store ?? createMemoryStore();
  const now = input.now ?? (() => new Date().toISOString());
  registerWorkspaceRoutes(app, {
    env: input.env,
    sessionWorkspaceId: input.sessionWorkspaceId,
    mailboxes: input.mailboxes,
    store,
    fetchImpl,
    tokenKey: input.tokenKey,
    now,
    exchangeCode: input.exchangeCode,
    exchangeRefresh: input.exchangeRefresh,
    verifyGmailHook: input.verifyGmailHook,
    verifyOutlookHook: input.verifyOutlookHook,
    ingest: input.ingest,
    rateHits: input.rateHits,
    imapSession: input.imapSession,
  });
  app.get("/api/health", (c) => c.json({ ok: true, product: PRODUCT_NAME }));
  app.get("/api/session", (c) => {
    if (input.env.AUTH_MODE !== "dev" || input.env.ENVIRONMENT === "production") {
      return c.json({ configured: false, auth: "unconfigured" });
    }
    const workspaceId = input.sessionWorkspaceId ?? "dev-workspace";
    c.header("set-cookie", `ec_session=${workspaceId}; HttpOnly; Path=/; SameSite=Lax`);
    return c.json({ configured: true, workspaceId, auth: "dev" });
  });
  app.post("/api/waitlist", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { email?: string };
    const email = body.email?.trim().toLowerCase() ?? "";
    if (!email.includes("@")) return c.json({ error: "Email is required." }, 400);
    await store.addWaitlist(email, now());
    return c.json({ queued: true, emailed: false });
  });
  async function encryptPush(value: string, key: Uint8Array): Promise<string> {
    const { encryptRefreshToken } = await import("../crypto/tokens");
    return encryptRefreshToken(value, key);
  }

  function devWorkspace(): string | null {
    if (input.env.AUTH_MODE !== "dev" || input.env.ENVIRONMENT === "production") return null;
    return input.sessionWorkspaceId ?? "dev-workspace";
  }

  app.post("/api/auth/register", async (c) => {
    const workspaceId = devWorkspace();
    if (!workspaceId) return c.json({ error: SIGN_IN_UNCONFIGURED_COPY }, 409);
    if (!input.tokenKey) return c.json({ error: "Credential encryption is not configured." }, 409);
    const body = (await c.req.json().catch(() => ({}))) as { username?: string; accountEmail?: string; password?: string };
    if (!body.username || !body.accountEmail || !body.password) return c.json({ error: "Account fields are required." }, 400);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(body.password), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 10000, hash: "SHA-256" }, key, 256));
    let binary = "";
    for (const byte of bits) binary += String.fromCharCode(byte);
    let saltText = "";
    for (const byte of salt) saltText += String.fromCharCode(byte);
    await store.upsertUser({
      id: crypto.randomUUID(),
      workspaceId,
      username: body.username,
      accountEmail: body.accountEmail,
      passwordHash: `${btoa(saltText)}.${btoa(binary)}`,
      createdAt: now(),
    });
    return c.json({ username: body.username, passwordStored: false });
  });

  app.post("/api/auth/webauthn/options", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { username?: string; kind?: "webauthn.create" | "webauthn.get" };
    if (!body.username) return c.json({ error: "Username is required." }, 400);
    const challenge = crypto.randomUUID();
    await store.putChallenge({
      id: crypto.randomUUID(),
      username: body.username,
      challenge,
      kind: body.kind === "webauthn.get" ? "webauthn.get" : "webauthn.create",
      expiresAt: new Date(Date.parse(now()) + 5 * 60 * 1000).toISOString(),
    });
    return c.json({ challenge, rpId: "emailcaptain", userVerification: "preferred" });
  });

  app.post("/api/auth/webauthn/finish", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      username?: string;
      kind?: "webauthn.create" | "webauthn.get";
      clientDataJson?: string;
      credentialId?: string;
      publicKey?: string;
    };
    const kind = body.kind === "webauthn.get" ? "webauthn.get" : "webauthn.create";
    const issued = body.username ? await store.takeChallenge(body.username, kind) : null;
    if (!issued || !body.clientDataJson || !clientDataMatches({ clientDataJson: body.clientDataJson, challenge: issued.challenge, type: kind })) {
      return c.json({ error: "Passkey challenge did not match." }, 409);
    }
    const user = await store.findUserByUsername(body.username!);
    if (!user) return c.json({ error: "Account was not found." }, 404);
    if (kind === "webauthn.create") {
      if (!body.credentialId || !body.publicKey) return c.json({ error: "Passkey fields are required." }, 400);
      await store.putCredential({ credentialId: body.credentialId, userId: user.id, publicKey: body.publicKey, createdAt: now() });
    } else if ((await store.listCredentials(user.id)).length === 0) {
      return c.json({ error: "Passkey was not found." }, 404);
    }
    return c.json({ username: user.username, workspaceId: user.workspaceId, passwordStored: false });
  });
  app.post("/api/auth/login", async (c) => {
    const workspaceId = devWorkspace();
    if (!workspaceId) return c.json({ error: SIGN_IN_UNCONFIGURED_COPY }, 409);
    const body = (await c.req.json().catch(() => ({}))) as { username?: string; password?: string };
    const user = body.username ? await store.findUserByUsername(body.username) : null;
    if (!user?.passwordHash || !body.password) return c.json({ error: "Account was not found." }, 404);
    const [saltText, hashText] = user.passwordHash.split(".");
    if (!saltText || !hashText) return c.json({ error: "Account was not found." }, 404);
    const salt = Uint8Array.from(atob(saltText), (char) => char.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(body.password), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 10000, hash: "SHA-256" }, key, 256));
    let binary = "";
    for (const byte of bits) binary += String.fromCharCode(byte);
    if (btoa(binary) !== hashText) return c.json({ error: "Account was not found." }, 404);
    return c.json({ username: user.username, workspaceId: user.workspaceId, passwordStored: false });
  });

  app.post("/api/mailboxes/:id/credential-health", async (c) => {
    const workspaceId = devWorkspace();
    if (!workspaceId) return c.json({ error: SIGN_IN_UNCONFIGURED_COPY }, 409);
    const body = (await c.req.json().catch(() => ({}))) as { expiresAt?: string | null; status?: "active" | "revoked" | "auth_failed"; expoPushToken?: string };
    const status = body.status === "revoked" || body.status === "auth_failed" ? body.status : "active";
    if (body.expoPushToken && !input.tokenKey) return c.json({ error: "Credential encryption is not configured." }, 409);
    await store.putCredentialHealth({
      mailboxId: c.req.param("id"),
      workspaceId,
      expiresAt: body.expiresAt ?? null,
      status,
      notifiedFor: body.expoPushToken && input.tokenKey ? "push" : null,
    });
    if (body.expoPushToken && input.tokenKey) {
      await store.enqueueNotice({
        id: crypto.randomUUID(),
        workspaceId,
        channel: "push",
        destination: await encryptPush(body.expoPushToken, input.tokenKey),
        subject: "Mailbox credential",
        body: "Push queued. Expo delivery is not called from this server.",
        createdAt: now(),
      });
    }
    return c.json({ mailboxId: c.req.param("id"), status, pushSent: false });
  });

  app.get("/api/notifications", async (c) => {
    const workspaceId = devWorkspace();
    if (!workspaceId) return c.json({ error: SIGN_IN_UNCONFIGURED_COPY }, 409);
    const rows = await store.listCredentialHealth(workspaceId);
    const banners: string[] = [];
    for (const row of rows) {
      const notice = credentialNotice({ now: now(), expiresAt: row.expiresAt, status: row.status as "active" | "revoked" | "auth_failed" });
      if (!notice.banner) continue;
      banners.push(notice.banner);
      const marker = `${row.status}:${row.expiresAt ?? ""}`;
      if (notice.notify && row.notifiedFor !== marker) {
        const account = (await store.listUsers(workspaceId))[0];
        if (account) {
          await store.enqueueNotice({
            id: crypto.randomUUID(),
            workspaceId,
            channel: "email",
            destination: account.accountEmail,
            subject: "Mailbox credential",
            body: notice.banner,
            createdAt: now(),
          });
        }
        await store.enqueueNotice({
          id: crypto.randomUUID(),
          workspaceId,
          channel: "in_app",
          destination: workspaceId,
          subject: "Mailbox credential",
          body: notice.banner,
          createdAt: now(),
        });
        await store.putCredentialHealth({ ...row, workspaceId, notifiedFor: marker });
      }
    }
    const queued = await store.listNotices(workspaceId);
    return c.json({ banners, queued, mailboxSend: false });
  });

  const driveScope = "https://www.googleapis.com/auth/drive.file";
  async function driveGate(c: { json: (body: unknown, status?: number) => Response }) {
    const workspaceId = devWorkspace();
    if (!workspaceId) return { response: c.json({ error: SIGN_IN_UNCONFIGURED_COPY }, 409) };
    const account = await store.ensureWorkspace(workspaceId);
    if (account.cap < 2) return { response: c.json({ error: "plan_required", scope: driveScope }, 409) };
    if (!input.env.GOOGLE_DRIVE_CLIENT_ID && !input.driveAccessToken) return { workspaceId, unconfigured: true as const };
    return { workspaceId, unconfigured: false as const };
  }
  app.get("/api/drive/sandbox", async (c) => {
    const gate = await driveGate(c);
    if ("response" in gate && gate.response) return gate.response;
    if (gate.unconfigured) return c.json({ configured: false, connected: false, scope: driveScope, files: [], error: "Google Drive is not configured." });
    const files = await store.listDriveFiles(gate.workspaceId);
    if (!input.driveAccessToken) {
      const origin = input.env.PUBLIC_APP_ORIGIN ?? "";
      const authorizeUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(input.env.GOOGLE_DRIVE_CLIENT_ID ?? "")}&response_type=code&scope=${encodeURIComponent(driveScope)}&redirect_uri=${encodeURIComponent(`${origin}/api/drive/sandbox/callback`)}`;
      return c.json({ configured: true, connected: false, scope: driveScope, files, authorizeUrl });
    }
    return c.json({ configured: true, connected: true, scope: driveScope, files });
  });
  app.post("/api/drive/sandbox/start", async (c) => {
    const gate = await driveGate(c);
    if ("response" in gate && gate.response) return gate.response;
    if (gate.unconfigured || !input.env.GOOGLE_DRIVE_CLIENT_ID) return c.json({ configured: false, error: "Google Drive is not configured." }, 409);
    const origin = input.env.PUBLIC_APP_ORIGIN ?? "";
    return c.json({
      configured: true,
      scope: driveScope,
      authorizeUrl: `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(input.env.GOOGLE_DRIVE_CLIENT_ID)}&response_type=code&scope=${encodeURIComponent(driveScope)}&redirect_uri=${encodeURIComponent(`${origin}/api/drive/sandbox/callback`)}`,
    });
  });
  app.post("/api/drive/sandbox/files", async (c) => {
    const gate = await driveGate(c);
    if ("response" in gate && gate.response) return gate.response;
    if (gate.unconfigured || !input.driveAccessToken) return c.json({ configured: Boolean(input.env.GOOGLE_DRIVE_CLIENT_ID), connected: false, error: "Google Drive is not configured." }, 409);
    const body = (await c.req.json().catch(() => ({}))) as { name?: string; mimeType?: string; parentId?: string };
    if (!body.name || !body.mimeType) return c.json({ error: "File fields are required." }, 400);
    const response = await fetchImpl("https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,webViewLink", {
      method: "POST",
      headers: { authorization: `Bearer ${input.driveAccessToken}`, "content-type": "application/json" },
      body: JSON.stringify({ name: body.name, mimeType: body.mimeType, parents: body.parentId ? [body.parentId] : undefined }),
    });
    if (!response.ok) return c.json({ error: "Google Drive request failed." }, 502);
    const created = (await response.json()) as { id?: string; name?: string; mimeType?: string; webViewLink?: string };
    if (!created.id) return c.json({ error: "Google Drive request failed." }, 502);
    await store.insertDriveFile({
      id: created.id,
      workspaceId: gate.workspaceId,
      name: created.name ?? body.name,
      mimeType: created.mimeType ?? body.mimeType,
      webViewLink: created.webViewLink ?? null,
      createdAt: now(),
    });
    return c.json({ id: created.id, name: created.name ?? body.name, mimeType: created.mimeType ?? body.mimeType, webViewLink: created.webViewLink ?? null, scope: driveScope });
  });
  app.get("/api/drive/sandbox/files/:id", async (c) => {
    const gate = await driveGate(c);
    if ("response" in gate && gate.response) return gate.response;
    if (gate.unconfigured || !input.driveAccessToken) return c.json({ error: "Google Drive is not configured." }, 409);
    const response = await fetchImpl(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(c.req.param("id"))}?fields=id,name,mimeType,webViewLink`, {
      headers: { authorization: `Bearer ${input.driveAccessToken}` },
    });
    if (!response.ok) return c.json({ error: "Google Drive request failed." }, 502);
    const file = (await response.json()) as { id?: string; name?: string; webViewLink?: string };
    return c.json({ id: file.id, name: file.name, webViewLink: file.webViewLink ?? null, scope: driveScope });
  });

  app.get("/api/billing", (c) =>
    c.json({
      banner: CHARGING_BANNER,
      billingStatus: "charging_disabled",
      billingPeriod: "unconfirmed",
      pricesAed: { one: 50, two: 100, three: 150 },
      docsPerMailbox: { one: 10, two: 15, three: 20 },
      charged: false,
    }),
  );
  app.post("/api/billing/plan-intent", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { requested?: "one" | "two" | "three" };
    const requested = body.requested === "two" || body.requested === "three" ? body.requested : "one";
    if (requested !== "one") {
      const assigned = assignPlan({
        requested,
        adminToken: c.req.header("x-emailcaptain-admin") ?? null,
        configuredToken: input.env.ADMIN_PLAN_TOKEN ?? null,
      });
      if ("error" in assigned) return c.json({ error: assigned.error, charged: false }, 409);
      return c.json(assigned);
    }
    const result = selectPlanIntent({
      requested,
      selfServeCapChanges: input.env.SELF_SERVE_CAP_CHANGES === "true",
    });
    if ("error" in result) return c.json({ error: "charging_disabled", charged: false }, 409);
    return c.json({ ...result, charged: false });
  });
  app.post("/api/assist", (c) => {
    if (input.env.AI_DRAFTS_ENABLED !== "true") return c.json({ error: ASSISTANCE_OFF_COPY }, 409);
    return c.json({ error: "Model credentials are not configured." }, 409);
  });
  app.notFound((c) => c.json({ error: "Not found" }, 404));
  return app;
}
