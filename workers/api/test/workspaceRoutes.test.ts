import { describe, expect, it, vi } from "vitest";
import {
  ADMIN_CONSENT_COPY,
  API_ROUTES,
  OAUTH_UNCONFIGURED_COPY,
  SIGN_IN_UNCONFIGURED_COPY,
} from "@emailcapain/domain";
import { decryptRefreshToken, encryptRefreshToken } from "../src/crypto/tokens";
import { createApp } from "../src/http/app";
import { createMemoryStore } from "../src/http/store";

const devEnv = {
  OAUTH_MODE: "unconfigured",
  AUTH_MODE: "dev",
  ENVIRONMENT: "test",
  SELF_SERVE_CAP_CHANGES: "false",
  AI_DRAFTS_ENABLED: "false",
};
const lockedEnv = {
  OAUTH_MODE: "unconfigured",
  AUTH_MODE: "unconfigured",
  ENVIRONMENT: "preview",
  SELF_SERVE_CAP_CHANGES: "false",
  AI_DRAFTS_ENABLED: "false",
};
const tokenKey = new Uint8Array(32).fill(9);

function concrete(path: string): string {
  return path.replaceAll(":messageId", "m1").replaceAll(":id", "mb-1");
}

describe("workspace routes", () => {
  it("registers every closed route and refuses send and permanent delete", async () => {
    const app = createApp({ env: lockedEnv, fetchImpl: vi.fn() });
    for (const route of API_ROUTES) {
      const response = await app.request(concrete(route.path), {
        method: route.method,
        body: route.method === "GET" ? undefined : "{}",
        headers: { "content-type": "application/json" },
      });
      expect(response.status, `${route.method} ${route.path}`).not.toBe(404);
    }
    const appDev = createApp({ env: devEnv, sessionWorkspaceId: "ws-a", fetchImpl: vi.fn() });
    expect((await appDev.request("/api/mailboxes/mb-1/messages/m1", { method: "DELETE" })).status).toBe(404);
    expect((await appDev.request("/api/mailboxes/mb-1/messages/m1/send", { method: "POST" })).status).toBe(404);
    expect((await appDev.request("/api/messages/send", { method: "POST" })).status).toBe(404);
  });

  it("refuses protected routes when sign-in is not configured and does not call a provider", async () => {
    const fetchImpl = vi.fn();
    const app = createApp({ env: lockedEnv, fetchImpl });
    const paths: [string, string][] = [
      ["/api/mailboxes", "GET"],
      ["/api/mailboxes/mb/messages", "GET"],
      ["/api/mailboxes/mb/drafts", "POST"],
      ["/api/mailboxes/mb/messages/m/trash", "POST"],
      ["/api/mailboxes/mb/messages/m/undo-trash", "POST"],
      ["/api/mailboxes/mb/disconnect", "POST"],
      ["/api/reminders", "GET"],
      ["/api/reminders", "POST"],
      ["/api/consent", "GET"],
    ];
    for (const [path, method] of paths) {
      const response = await app.request(path, {
        method,
        body: method === "GET" ? undefined : "{}",
        headers: { "content-type": "application/json", "idempotency-key": "k" },
      });
      expect(response.status, path).toBe(409);
      expect(await response.json()).toEqual({ error: SIGN_IN_UNCONFIGURED_COPY });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("starts gmail PKCE against the workspace and stores only ciphertext", async () => {
    const store = createMemoryStore();
    const app = createApp({
      env: {
        ...devEnv,
        OAUTH_MODE: "configured",
        GMAIL_CLIENT_ID: "google-client",
        PUBLIC_APP_ORIGIN: "https://app.example",
      },
      sessionWorkspaceId: "ws-a",
      store,
      tokenKey,
      fetchImpl: vi.fn(),
    });
    const start = await app.request("/api/mailboxes/gmail/start", { method: "POST" });
    expect(start.status).toBe(200);
    const body = (await start.json()) as { authorizationUrl: string; state: string };
    expect(body.authorizationUrl).toContain("code_challenge_method=S256");
    expect(body.authorizationUrl).toContain("gmail.modify");
    expect(body.authorizationUrl).not.toContain("mail.google.com");
    expect(body.authorizationUrl).toContain(`state=${body.state}`);
    const tx = await store.getOauth(body.state);
    expect(tx?.workspaceId).toBe("ws-a");
    const verifier = await decryptRefreshToken(tx!.codeVerifierCiphertext, tokenKey);
    expect(JSON.stringify(body)).not.toContain(verifier);
    expect(tx?.codeVerifierCiphertext).not.toContain(verifier);

    const other = createApp({
      env: {
        ...devEnv,
        OAUTH_MODE: "configured",
        GMAIL_CLIENT_ID: "google-client",
        PUBLIC_APP_ORIGIN: "https://app.example",
      },
      sessionWorkspaceId: "ws-b",
      store,
      tokenKey,
      fetchImpl: vi.fn(),
    });
    expect((await other.request(`/api/mailboxes/gmail/callback?code=abc&state=${body.state}`)).status).toBe(404);
  });

  it("keeps provider draft, trash, undo, and history inside the owning workspace", async () => {
    const store = createMemoryStore();
    await store.ensureWorkspace("ws-a");
    const ciphertext = await encryptRefreshToken("refresh-secret", tokenKey);
    await store.insertMailbox({
      id: "mb-a",
      workspaceId: "ws-a",
      provider: "gmail",
      emailAddress: "owner@example.com",
      connectionState: "connected",
      refreshTokenCiphertext: ciphertext,
      scopes: "openid email profile https://www.googleapis.com/auth/gmail.modify",
      historyCursor: "100",
      deltaLink: null,
    });
    const calls: { url: string; method: string; authorization: string; body: string }[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        method: init?.method ?? "GET",
        authorization: headers.get("authorization") ?? "",
        body: String(init?.body ?? ""),
      });
      if (url.includes("/history")) return new Response("missing", { status: 404 });
      if (url.includes("/messages?")) {
        return new Response(JSON.stringify({ messages: [{ id: "m1" }], historyId: "55" }), { status: 200 });
      }
      if (url.includes("/messages/m1?")) {
        return new Response(
          JSON.stringify({
            id: "m1",
            threadId: "t1",
            labelIds: ["INBOX", "IMPORTANT"],
            internalDate: "1700000000000",
            sizeEstimate: 42,
            payload: {
              headers: [
                { name: "Subject", value: "From the mailbox" },
                { name: "From", value: "a@example.com" },
                { name: "To", value: "owner@example.com" },
              ],
            },
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/drafts")) return new Response(JSON.stringify({ id: "draft-7" }), { status: 200 });
      if (url.endsWith("/modify")) return new Response("{}", { status: 200 });
      throw new Error(`unexpected ${url}`);
    });
    const app = createApp({
      env: devEnv,
      sessionWorkspaceId: "ws-a",
      store,
      tokenKey,
      fetchImpl,
      exchangeRefresh: async ({ refreshToken }) => {
        expect(refreshToken).toBe("refresh-secret");
        return { accessToken: "access-token" };
      },
    });
    const other = createApp({
      env: devEnv,
      sessionWorkspaceId: "ws-b",
      store,
      tokenKey,
      fetchImpl,
      exchangeRefresh: async () => ({ accessToken: "other" }),
    });

    const listed = await app.request("/api/mailboxes/mb-a/messages");
    expect(listed.status).toBe(200);
    const listedBody = (await listed.json()) as { messages: { subject: string; labelState: string | null }[] };
    expect(listedBody.messages.map((message) => message.subject)).toEqual(["From the mailbox"]);
    expect(JSON.stringify(listedBody)).not.toMatch(/snippet|textBody|rawMime/);
    expect(calls.some((call) => call.url.includes("/history"))).toBe(true);
    expect(calls.some((call) => call.url.includes("format=metadata"))).toBe(true);
    expect(calls.some((call) => call.url.includes("format=full"))).toBe(false);
    expect(calls.every((call) => call.authorization === "Bearer access-token")).toBe(true);
    expect(calls.every((call) => call.method !== "DELETE")).toBe(true);
    expect((await other.request("/api/mailboxes/mb-a/messages")).status).toBe(404);

    const unconsented = await app.request("/api/mailboxes/mb-a/drafts", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "draft-key" },
      body: JSON.stringify({
        from: "owner@example.com",
        to: ["client@example.com"],
        subject: "Hello",
        text: "Body that must not be stored",
      }),
    });
    expect(unconsented.status).toBe(409);
    expect(calls.some((call) => call.url.endsWith("/drafts"))).toBe(false);

    expect((await app.request("/api/consent", { method: "POST", body: JSON.stringify({ accepted: true }), headers: { "content-type": "application/json" } })).status).toBe(200);
    const saved = await app.request("/api/mailboxes/mb-a/drafts", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "draft-key" },
      body: JSON.stringify({
        from: "owner@example.com",
        to: ["client@example.com"],
        subject: "Hello",
        text: "Body that must not be stored",
      }),
    });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ providerDraftId: "draft-7", location: "provider" });
    const replay = await app.request("/api/mailboxes/mb-a/drafts", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "draft-key" },
      body: JSON.stringify({
        from: "owner@example.com",
        to: ["client@example.com"],
        subject: "Hello",
        text: "different body",
      }),
    });
    expect(await replay.json()).toMatchObject({ providerDraftId: "draft-7" });
    expect(calls.filter((call) => call.url.endsWith("/drafts"))).toHaveLength(1);
    expect(JSON.stringify(await store.listDrafts("ws-a", "mb-a"))).not.toContain("Body that must not be stored");
    expect((await other.request("/api/mailboxes/mb-a/drafts", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": "x" }, body: "{}" })).status).toBe(404);

    const trashed = await app.request("/api/mailboxes/mb-a/messages/m1/trash", { method: "POST" });
    expect(trashed.status).toBe(200);
    expect(await trashed.json()).toMatchObject({ action: "move_to_trash" });
    const undo = await app.request("/api/mailboxes/mb-a/messages/m1/undo-trash", { method: "POST" });
    expect(undo.status).toBe(200);
    const modify = calls.filter((call) => call.url.endsWith("/modify"));
    expect(modify).toHaveLength(2);
    expect(modify[0]?.body).toContain("TRASH");
    expect(modify[1]?.body).toContain("INBOX");
    expect(modify.every((call) => call.method === "POST")).toBe(true);
    expect((await other.request("/api/mailboxes/mb-a/messages/m1/trash", { method: "POST" })).status).toBe(404);

    const suggested = await app.request("/api/mailboxes/mb-a/messages/m1/label-suggestion", { method: "POST" });
    expect(await suggested.json()).toMatchObject({ labelState: "suggestion" });
    const applied = await app.request("/api/mailboxes/mb-a/messages/m1/apply-label", { method: "POST" });
    expect(await applied.json()).toMatchObject({ labelState: "applied" });
    expect((await app.request("/api/mailboxes/mb-a/messages/m1/apply-label", { method: "POST" })).status).toBe(409);

    const disconnected = await app.request("/api/mailboxes/mb-a/disconnect", { method: "POST" });
    expect(await disconnected.json()).toMatchObject({ connectionState: "not_connected" });
    expect((await store.getMailbox("mb-a"))?.refreshTokenCiphertext).toBeNull();
    const callsAfter = calls.length;
    const after = await app.request("/api/mailboxes/mb-a/messages");
    expect(await after.json()).toMatchObject({ messages: [], sync: "not_connected" });
    expect(calls).toHaveLength(callsAfter);

    await store.updateMailbox({
      ...(await store.getMailbox("mb-a"))!,
      connectionState: "connected",
      refreshTokenCiphertext: ciphertext,
    });
    const unconfiguredSync = createApp({ env: devEnv, sessionWorkspaceId: "ws-a", store, fetchImpl });
    const blockedSync = await unconfiguredSync.request("/api/mailboxes/mb-a/messages");
    expect(await blockedSync.json()).toMatchObject({
      messages: [],
      sync: "not_configured",
      error: OAUTH_UNCONFIGURED_COPY,
    });
    expect(calls).toHaveLength(callsAfter);
  });

  it("keeps stored mail when a later gmail sync has an empty delta and when the provider fails", async () => {
    const store = createMemoryStore();
    await store.ensureWorkspace("ws-a");
    const ciphertext = await encryptRefreshToken("refresh-secret", tokenKey);
    await store.insertMailbox({
      id: "mb-a",
      workspaceId: "ws-a",
      provider: "gmail",
      emailAddress: "owner@example.com",
      connectionState: "connected",
      refreshTokenCiphertext: ciphertext,
      scopes: "openid email profile https://www.googleapis.com/auth/gmail.modify",
      historyCursor: null,
      deltaLink: null,
    });
    let phase: "list" | "empty" | "down" = "list";
    const fetchImpl = vi.fn(async (url: string) => {
      if (phase === "down") throw new Error("provider down");
      if (url.includes("/history")) {
        return new Response(JSON.stringify({ history: [], historyId: "56" }), { status: 200 });
      }
      if (url.includes("/messages?")) {
        return new Response(JSON.stringify({ messages: [{ id: "m1" }], historyId: "55" }), { status: 200 });
      }
      if (url.includes("/messages/m1?")) {
        return new Response(
          JSON.stringify({
            id: "m1",
            threadId: "t1",
            labelIds: ["INBOX"],
            internalDate: "1700000000000",
            sizeEstimate: 10,
            payload: { headers: [{ name: "Subject", value: "Kept" }, { name: "From", value: "sender@example.com" }, { name: "To", value: "owner@example.com" }] },
          }),
          { status: 200 },
        );
      }
      throw new Error(`unexpected ${url}`);
    });
    const app = createApp({
      env: devEnv,
      sessionWorkspaceId: "ws-a",
      store,
      tokenKey,
      fetchImpl,
      exchangeRefresh: async () => ({ accessToken: "access-token" }),
    });
    const first = await app.request("/api/mailboxes/mb-a/messages");
    expect(await first.json()).toMatchObject({ sync: "ok", messages: [{ subject: "Kept", from: "sender@example.com", threadId: "t1" }] });
    phase = "empty";
    const second = await app.request("/api/mailboxes/mb-a/messages");
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ sync: "ok", messages: [{ subject: "Kept", providerMessageId: "m1" }] });
    phase = "down";
    const failed = await app.request("/api/mailboxes/mb-a/messages");
    expect(failed.status).toBe(200);
    expect(await failed.json()).toMatchObject({
      sync: "provider_failed",
      error: "Provider request failed.",
      messages: [{ subject: "Kept" }],
    });
  });

  it("saves a gmail draft with the document and an outlook reply with the typed text", async () => {
    const store = createMemoryStore();
    await store.ensureWorkspace("ws-a");
    await store.setConsent("ws-a", "2026-11-08T00:00:00.000Z");
    const ciphertext = await encryptRefreshToken("refresh-secret", tokenKey);
    await store.insertMailbox({
      id: "mb-a",
      workspaceId: "ws-a",
      provider: "gmail",
      emailAddress: "owner@example.com",
      connectionState: "connected",
      refreshTokenCiphertext: ciphertext,
      scopes: "openid email profile https://www.googleapis.com/auth/gmail.modify",
      historyCursor: null,
      deltaLink: null,
    });
    await store.insertMailbox({
      id: "mb-o",
      workspaceId: "ws-a",
      provider: "outlook",
      emailAddress: "owner@contoso.example",
      connectionState: "connected",
      refreshTokenCiphertext: ciphertext,
      scopes: "offline_access User.Read Mail.ReadWrite",
      historyCursor: null,
      deltaLink: null,
    });
    const calls: { url: string; method: string; body: string }[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? "GET", body: String(init?.body ?? "") });
      if (url.endsWith("/drafts")) return new Response(JSON.stringify({ id: "gdraft" }), { status: 200 });
      if (url.endsWith("/createReply")) return new Response(JSON.stringify({ id: "oreply" }), { status: 201 });
      if (url.includes("/me/messages/oreply") && (init?.method ?? "GET") === "PATCH") {
        return new Response(JSON.stringify({ id: "oreply" }), { status: 200 });
      }
      if (url.endsWith("/attachments")) return new Response("{}", { status: 201 });
      throw new Error(`unexpected ${url}`);
    });
    const app = createApp({
      env: devEnv,
      sessionWorkspaceId: "ws-a",
      store,
      tokenKey,
      fetchImpl,
      exchangeRefresh: async () => ({ accessToken: "access-token" }),
    });
    const pdf = btoa("brief");
    const gmail = await app.request("/api/mailboxes/mb-a/drafts", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "doc-1" },
      body: JSON.stringify({
        from: "owner@example.com",
        to: ["sender@example.com"],
        subject: "Review",
        text: "Please review the attached brief",
        threadId: "t1",
        attachments: [{ filename: "brief.pdf", contentType: "application/pdf", base64: pdf }],
      }),
    });
    expect(gmail.status).toBe(200);
    const gmailBody = (await gmail.json()) as { providerDraftId: string; documents?: { filename: string }[] };
    expect(gmailBody.providerDraftId).toBe("gdraft");
    expect(gmailBody.documents).toEqual([{ filename: "brief.pdf", contentType: "application/pdf" }]);
    const posted = JSON.parse(calls.find((call) => call.url.endsWith("/drafts"))?.body ?? "{}") as {
      message?: { raw?: string; threadId?: string };
    };
    const mime = Buffer.from(String(posted.message?.raw ?? "").replaceAll("-", "+").replaceAll("_", "/"), "base64").toString("utf8");
    expect(mime).toContain('filename="brief.pdf"');
    expect(posted.message?.threadId).toBe("t1");
    expect(JSON.stringify(await store.listDrafts("ws-a", "mb-a"))).not.toContain("brief");
    const outlook = await app.request("/api/mailboxes/mb-o/drafts", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "doc-2" },
      body: JSON.stringify({
        from: "owner@contoso.example",
        to: ["sender@example.com"],
        subject: "Re: Invoice",
        text: "The reply text",
        inReplyTo: "om1",
        attachments: [{ filename: "note.txt", contentType: "text/plain", base64: btoa("A") }],
      }),
    });
    expect(outlook.status).toBe(200);
    const patched = calls.find((call) => call.method === "PATCH");
    expect(patched?.url).toContain("/me/messages/oreply");
    expect(patched?.body).toContain("The reply text");
    expect(patched?.body).toContain("sender@example.com");
    expect(calls.some((call) => call.url.endsWith("/attachments"))).toBe(true);
    expect(calls.some((call) => /\/send|sendmail/i.test(call.url))).toBe(false);
  });

  it("saves an outlook draft and moves it reversibly without Mail.Send or delete", async () => {
    const store = createMemoryStore();
    await store.ensureWorkspace("ws-a");
    await store.insertMailbox({
      id: "mb-o",
      workspaceId: "ws-a",
      provider: "outlook",
      emailAddress: "owner@contoso.example",
      connectionState: "connected",
      refreshTokenCiphertext: await encryptRefreshToken("outlook-refresh", tokenKey),
      scopes: "offline_access User.Read Mail.ReadWrite",
      historyCursor: null,
      deltaLink: null,
    });
    const calls: { url: string; method: string; body: string }[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? "GET", body: String(init?.body ?? "") });
      if (url.includes("/mailFolders/inbox/messages")) {
        return new Response(
          JSON.stringify({
            value: [
              {
                id: "om1",
                conversationId: "thread",
                subject: "Outlook header",
                from: { emailAddress: { address: "a@example.com" } },
                toRecipients: [{ emailAddress: { address: "owner@contoso.example" } }],
                receivedDateTime: "2026-11-08T00:00:00.000Z",
                hasAttachments: false,
                parentFolderId: "inbox",
              },
            ],
            "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta?$deltatoken=abc",
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("/me/messages")) return new Response(JSON.stringify({ id: "odraft" }), { status: 201 });
      if (url.endsWith("/move")) return new Response(JSON.stringify({ id: "om1" }), { status: 201 });
      throw new Error(`unexpected ${url}`);
    });
    const app = createApp({
      env: devEnv,
      sessionWorkspaceId: "ws-a",
      store,
      tokenKey,
      fetchImpl,
      exchangeRefresh: async () => ({ accessToken: "outlook-access" }),
    });
    await app.request("/api/consent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accepted: true }),
    });
    const synced = await app.request("/api/mailboxes/mb-o/messages");
    expect(await synced.json()).toMatchObject({ messages: [{ subject: "Outlook header" }] });
    expect(calls.some((call) => call.url.includes("$select="))).toBe(true);
    expect(calls.some((call) => call.url.toLowerCase().includes("body"))).toBe(false);
    const draft = await app.request("/api/mailboxes/mb-o/drafts", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "o-1" },
      body: JSON.stringify({
        from: "owner@contoso.example",
        to: ["client@example.com"],
        subject: "Reply later",
        text: "Outlook body must not be stored",
      }),
    });
    expect(await draft.json()).toMatchObject({ providerDraftId: "odraft" });
    expect(calls.some((call) => call.url.endsWith("/me/messages") && call.method === "POST")).toBe(true);
    expect(calls.some((call) => /mail\.send|\/send/i.test(call.url))).toBe(false);
    expect(JSON.stringify(await store.listDrafts("ws-a", "mb-o"))).not.toContain("Outlook body must not be stored");
    const trashed = await app.request("/api/mailboxes/mb-o/messages/om1/trash", { method: "POST" });
    expect(trashed.status).toBe(200);
    const undo = await app.request("/api/mailboxes/mb-o/messages/om1/undo-trash", { method: "POST" });
    expect(undo.status).toBe(200);
    const moves = calls.filter((call) => call.url.endsWith("/move"));
    expect(moves.map((call) => call.method)).toEqual(["POST", "POST"]);
    expect(moves[0]?.body).toContain("deleteditems");
    expect(moves[1]?.body).toContain("inbox");
    expect(calls.every((call) => call.method !== "DELETE")).toBe(true);
  });

  it("keeps reminders in the workspace and does not mail them", async () => {
    const store = createMemoryStore();
    const fetchImpl = vi.fn();
    const app = createApp({ env: devEnv, sessionWorkspaceId: "ws-a", store, fetchImpl });
    const other = createApp({ env: devEnv, sessionWorkspaceId: "ws-b", store, fetchImpl });
    const created = await app.request("/api/reminders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mailboxId: "mb-a", providerMessageId: "m1", note: "Call the client tomorrow" }),
    });
    expect(created.status).toBe(200);
    const row = (await created.json()) as { id: string; status: string; channel: string; scheduledFor: string | null };
    expect(row).toMatchObject({ status: "pending", channel: "in_app", scheduledFor: null });
    const scheduled = await app.request(`/api/reminders/${row.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scheduledFor: "2026-11-09T09:00:00.000Z" }),
    });
    expect(await scheduled.json()).toMatchObject({ status: "scheduled", scheduledFor: "2026-11-09T09:00:00.000Z" });
    await expect((await app.request("/api/reminders")).json()).resolves.toMatchObject({
      reminders: [expect.objectContaining({ note: "Call the client tomorrow" })],
    });
    expect(await (await other.request("/api/reminders")).json()).toEqual({ reminders: [] });
    expect((await other.request(`/api/reminders/${row.id}`, { method: "PATCH", body: "{}", headers: { "content-type": "application/json" } })).status).toBe(404);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("classifies outlook admin consent without storing a token", async () => {
    const store = createMemoryStore();
    const app = createApp({
      env: {
        ...devEnv,
        OAUTH_MODE: "configured",
        OUTLOOK_CLIENT_ID: "ms-client",
        PUBLIC_APP_ORIGIN: "https://app.example",
      },
      sessionWorkspaceId: "ws-a",
      store,
      tokenKey,
      exchangeCode: async () => ({ error: "access_denied", errorDescription: "AADSTS65001 admin consent" }),
      fetchImpl: vi.fn(),
    });
    const start = await app.request("/api/mailboxes/outlook/start", { method: "POST" });
    const { state, authorizationUrl } = (await start.json()) as { state: string; authorizationUrl: string };
    expect(authorizationUrl).toContain("Mail.ReadWrite");
    expect(authorizationUrl).not.toContain("Mail.Send");
    const callback = await app.request(`/api/mailboxes/outlook/callback?error=access_denied&error_description=${encodeURIComponent("AADSTS65001 admin consent")}&state=${state}`);
    expect(callback.status).toBe(200);
    const body = await callback.json();
    expect(body).toMatchObject({ connectionState: "admin_consent_required", message: ADMIN_CONSENT_COPY });
    expect(JSON.stringify(body)).not.toMatch(/refresh/i);
    const mailboxes = await store.listMailboxes("ws-a");
    expect(mailboxes[0]?.refreshTokenCiphertext).toBeNull();
  });

  it("still reports oauth as unconfigured when client ids are absent", async () => {
    const app = createApp({ env: devEnv, sessionWorkspaceId: "ws-a", fetchImpl: vi.fn() });
    const gmail = await app.request("/api/mailboxes/gmail/start", { method: "POST" });
    expect(gmail.status).toBe(409);
    expect(await gmail.json()).toEqual({ error: OAUTH_UNCONFIGURED_COPY });
  });

  it("accepts a verified gmail hook once and drops a duplicate without a body", async () => {
    const store = createMemoryStore();
    await store.ensureWorkspace("ws-a");
    await store.insertMailbox({
      id: "mb-a",
      workspaceId: "ws-a",
      provider: "gmail",
      emailAddress: "owner@example.com",
      connectionState: "connected",
      refreshTokenCiphertext: "cipher",
      scopes: "openid",
      historyCursor: null,
      deltaLink: null,
    });
    const sent: unknown[] = [];
    const data = btoa(JSON.stringify({ emailAddress: "owner@example.com", historyId: "9" }));
    const app = createApp({
      env: devEnv,
      store,
      verifyGmailHook: async () => true,
      ingest: { send: async (job) => void sent.push(job) },
      fetchImpl: vi.fn(),
    });
    const payload = JSON.stringify({ message: { messageId: "pubsub-1", data } });
    const first = await app.request("/api/hooks/gmail", { method: "POST", body: payload, headers: { "content-type": "application/json" } });
    const second = await app.request("/api/hooks/gmail", { method: "POST", body: payload, headers: { "content-type": "application/json" } });
    expect(first.status).toBe(202);
    expect(await second.json()).toMatchObject({ status: "duplicate" });
    expect(sent).toEqual([{ provider: "gmail", mailboxId: "mb-a", notificationId: "pubsub-1" }]);
    expect(JSON.stringify(sent)).not.toContain("historyId");
    const unverified = createApp({ env: devEnv, store, fetchImpl: vi.fn() });
    expect((await unverified.request("/api/hooks/gmail", { method: "POST", body: payload, headers: { "content-type": "application/json" } })).status).toBe(401);
  });

  it("rate limits draft saves for a workspace", async () => {
    const store = createMemoryStore();
    await store.ensureWorkspace("ws-a");
    await store.insertMailbox({
      id: "mb-a",
      workspaceId: "ws-a",
      provider: "gmail",
      emailAddress: "owner@example.com",
      connectionState: "connected",
      refreshTokenCiphertext: await encryptRefreshToken("refresh-secret", tokenKey),
      scopes: "openid email profile https://www.googleapis.com/auth/gmail.modify",
      historyCursor: null,
      deltaLink: null,
    });
    let drafts = 0;
    const app = createApp({
      env: devEnv,
      sessionWorkspaceId: "ws-a",
      store,
      tokenKey,
      exchangeRefresh: async () => ({ accessToken: "access-token" }),
      fetchImpl: async (url: string) => {
        if (String(url).endsWith("/drafts")) {
          drafts += 1;
          return new Response(JSON.stringify({ id: `draft-${drafts}` }), { status: 200 });
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    await app.request("/api/consent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accepted: true }),
    });
    for (let i = 0; i < 30; i += 1) {
      const response = await app.request("/api/mailboxes/mb-a/drafts", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": `k-${i}` },
        body: JSON.stringify({ from: "owner@example.com", to: ["client@example.com"], subject: "Hello", text: "Body" }),
      });
      expect(response.status).toBe(200);
    }
    const limited = await app.request("/api/mailboxes/mb-a/drafts", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "k-30" },
      body: JSON.stringify({ from: "owner@example.com", to: ["client@example.com"], subject: "Hello", text: "Body" }),
    });
    expect(limited.status).toBe(429);
    expect(drafts).toBe(30);
  });
});
