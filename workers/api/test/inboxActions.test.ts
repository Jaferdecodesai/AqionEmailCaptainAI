import { describe, expect, it, vi } from "vitest";
import { encryptRefreshToken } from "../src/crypto/tokens";
import { createApp } from "../src/http/app";
import { createMemoryStore } from "../src/http/store";

const tokenKey = new Uint8Array(32).fill(4);
const env = { OAUTH_MODE: "unconfigured", AUTH_MODE: "dev", ENVIRONMENT: "test", SELF_SERVE_CAP_CHANGES: "false", AI_DRAFTS_ENABLED: "false" };

async function seeded() {
  const store = createMemoryStore();
  await store.ensureWorkspace("ws-a");
  await store.insertMailbox({
    id: "mb-a",
    workspaceId: "ws-a",
    provider: "gmail",
    emailAddress: "owner@example.com",
    connectionState: "connected",
    refreshTokenCiphertext: await encryptRefreshToken("refresh-secret", tokenKey),
    scopes: "openid",
    historyCursor: null,
    deltaLink: null,
  });
  await store.upsertMessage({
    id: "mb-a:m1",
    workspaceId: "ws-a",
    mailboxId: "mb-a",
    providerMessageId: "m1",
    providerThreadId: "t1",
    fromAddress: "news@example.com",
    toAddresses: "owner@example.com",
    subject: "Weekly digest",
    internalDate: "2026-10-01T00:00:00.000Z",
    labelIds: ["INBOX"],
    size: 20,
    hasAttachments: false,
  });
  await store.upsertMessage({
    id: "mb-a:m2",
    workspaceId: "ws-a",
    mailboxId: "mb-a",
    providerMessageId: "m2",
    providerThreadId: "t2",
    fromAddress: "boss@example.com",
    toAddresses: "owner@example.com",
    subject: "Keep",
    internalDate: "2026-11-01T00:00:00.000Z",
    labelIds: ["INBOX", "STARRED"],
    size: 20,
    hasAttachments: false,
  });
  return store;
}

describe("inbox actions", () => {
  it("archives only with a verified provider result and can undo", async () => {
    const store = await seeded();
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const app = createApp({
      env,
      sessionWorkspaceId: "ws-a",
      store,
      tokenKey,
      fetchImpl,
      exchangeRefresh: async () => ({ accessToken: "access-token" }),
    });
    const archived = await app.request("/api/mailboxes/mb-a/messages/m1/archive", { method: "POST" });
    expect(await archived.json()).toMatchObject({ action: "archive", verified: true, undoSupported: true });
    const undone = await app.request("/api/mailboxes/mb-a/messages/m1/undo-archive", { method: "POST" });
    expect(await undone.json()).toMatchObject({ action: "undo_archive", verified: true, restored: "INBOX" });
    const blocked = createApp({ env, sessionWorkspaceId: "ws-a", store, fetchImpl });
    const refused = await blocked.request("/api/mailboxes/mb-a/messages/m2/archive", { method: "POST" });
    expect(await refused.json()).toMatchObject({ verified: false });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("previews cleanup without trashing protected mail and dry-runs rules", async () => {
    const store = await seeded();
    const fetchImpl = vi.fn();
    const app = createApp({ env, sessionWorkspaceId: "ws-a", store, fetchImpl });
    const cleanup = await app.request("/api/mailboxes/mb-a/cleanup");
    const body = (await cleanup.json()) as { excludedIds: string[]; groups: { messageIds: string[] }[]; autoTrash: boolean };
    expect(body.autoTrash).toBe(false);
    expect(body.excludedIds).toEqual(["m2"]);
    expect(body.groups.some((group) => group.messageIds.includes("m2"))).toBe(false);
    const unconfirmed = await app.request("/api/mailboxes/mb-a/cleanup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirmed: false, messageIds: ["m1"] }),
    });
    expect(unconfirmed.status).toBe(409);
    const dry = await app.request("/api/mailboxes/mb-a/rules/dry-run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sender: "news@example.com", action: "archive" }),
    });
    expect(await dry.json()).toMatchObject({ dryRun: true, applied: false, matches: [{ id: "m1", subject: "Weekly digest" }] });
    const trashRule = await app.request("/api/mailboxes/mb-a/rules/apply", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sender: "news@example.com", action: "trash", confirm: true, dryRun: false }),
    });
    expect(trashRule.status).toBe(409);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("does not cancel a follow-up without reply evidence", async () => {
    const store = await seeded();
    const app = createApp({ env, sessionWorkspaceId: "ws-a", store, fetchImpl: vi.fn() });
    const created = await app.request("/api/reminders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mailboxId: "mb-a", providerMessageId: "m1", note: "Follow up" }),
    });
    const { id } = (await created.json()) as { id: string };
    const cancelled = await app.request(`/api/reminders/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "cancelled" }),
    });
    expect(cancelled.status).toBe(409);
    expect(await cancelled.json()).toMatchObject({ error: "no_reply_evidence", delivered: false });
  });
});