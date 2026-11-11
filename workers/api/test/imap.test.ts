import { describe, expect, it, vi } from "vitest";
import { buildImapAppend } from "@emailcapain/domain";
import { decryptRefreshToken } from "../src/crypto/tokens";
import { createApp } from "../src/http/app";
import { createMemoryStore } from "../src/http/store";
import type { ImapSession } from "../src/providers/imapWire";

function scripted(login: "ok" | "auth_failed" = "ok"): ImapSession {
  return {
    async login() {
      return login === "ok" ? { ok: true } : { ok: false, error: "auth_failed" };
    },
    async append(input) {
      const command = buildImapAppend({ folder: input.folder, raw: input.raw }).command;
      if (login === "auth_failed") return { ok: false, error: "auth_failed", command };
      return { ok: true, uid: "uid-1", command };
    },
  };
}

const env = {
  OAUTH_MODE: "unconfigured",
  AUTH_MODE: "dev",
  ENVIRONMENT: "test",
  SELF_SERVE_CAP_CHANGES: "false",
  AI_DRAFTS_ENABLED: "false",
};
const tokenKey = new Uint8Array(32).fill(7);

describe("imap app passwords", () => {
  it("refuses to store an app password when encryption is not configured", async () => {
    const app = createApp({ env, fetchImpl: vi.fn(), store: createMemoryStore() });
    const response = await app.request("/api/mailboxes/imap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: "yahoo", emailAddress: "a@yahoo.com", appPassword: "secret-app" }),
    });
    expect(response.status).toBe(409);
    expect(JSON.stringify(await response.json())).not.toContain("secret-app");
  });

  it("stores ciphertext only and does not open a network connection", async () => {
    const store = createMemoryStore();
    const fetchImpl = vi.fn();
    const app = createApp({ env, fetchImpl, store, tokenKey, sessionWorkspaceId: "ws-imap", imapSession: scripted() });
    const response = await app.request("/api/mailboxes/imap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: "yahoo", emailAddress: "a@yahoo.com", appPassword: "secret-app" }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(JSON.stringify(body)).not.toContain("secret-app");
    expect(body).toMatchObject({ provider: "yahoo", passwordStored: false, connectionState: "connected" });
    const saved = (await store.listMailboxes("ws-imap")).find((row) => row.provider === "yahoo");
    expect(saved?.refreshTokenCiphertext).toBeTruthy();
    expect(saved?.refreshTokenCiphertext).not.toContain("secret-app");
    expect(await decryptRefreshToken(saved!.refreshTokenCiphertext!, tokenKey)).toBe("secret-app");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a failed IMAP login and appends a draft without sending", async () => {
    const store = createMemoryStore();
    const fetchImpl = vi.fn();
    const denied = createApp({ env, fetchImpl, store, tokenKey, sessionWorkspaceId: "ws-imap", imapSession: scripted("auth_failed") });
    const failed = await denied.request("/api/mailboxes/imap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: "aol", emailAddress: "a@aol.com", appPassword: "secret-app" }),
    });
    expect(failed.status).toBe(401);
    expect(await store.listMailboxes("ws-imap")).toHaveLength(0);
    const app = createApp({ env, fetchImpl, store, tokenKey, sessionWorkspaceId: "ws-imap", imapSession: scripted() });
    await app.request("/api/mailboxes/imap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: "yahoo", emailAddress: "a@yahoo.com", appPassword: "secret-app" }),
    });
    await app.request("/api/consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ accepted: true }) });
    const mailbox = (await store.listMailboxes("ws-imap")).find((row) => row.provider === "yahoo");
    const draft = await app.request(`/api/mailboxes/${mailbox?.id}/drafts`, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": "draft-1" },
      body: JSON.stringify({ from: "a@yahoo.com", to: ["b@example.com"], subject: "Hello", text: "Draft body" }),
    });
    expect(draft.status).toBe(200);
    const body = (await draft.json()) as { command?: string; providerDraftId?: string };
    expect(body.command).toBe("APPEND");
    expect(body.providerDraftId).toBe("uid-1");
    expect(JSON.stringify(body)).not.toContain("secret-app");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});