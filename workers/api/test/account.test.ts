import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/http/app";
import { createMemoryStore } from "../src/http/store";

const env = {
  OAUTH_MODE: "unconfigured",
  AUTH_MODE: "dev",
  ENVIRONMENT: "test",
  SELF_SERVE_CAP_CHANGES: "false",
  AI_DRAFTS_ENABLED: "false",
};

describe("account login, notices, and drive sandbox", () => {
  it("stores a password hash, checks the passkey challenge, and does not keep the password", async () => {
    const store = createMemoryStore();
    const fetchImpl = vi.fn();
    const app = createApp({ env, fetchImpl, store, tokenKey: new Uint8Array(32).fill(3), sessionWorkspaceId: "ws-login" });
    const registered = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "ada", accountEmail: "ada@example.com", password: "correct horse" }),
    });
    expect(registered.status).toBe(200);
    expect(JSON.stringify(await registered.json())).not.toContain("correct horse");
    const user = await store.findUserByUsername("ada");
    expect(user?.passwordHash).toBeTruthy();
    expect(user?.passwordHash).not.toContain("correct horse");
    const options = await app.request("/api/auth/webauthn/options", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "ada", kind: "webauthn.create" }),
    });
    const challenge = ((await options.json()) as { challenge: string }).challenge;
    const finished = await app.request("/api/auth/webauthn/finish", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "ada",
        kind: "webauthn.create",
        credentialId: "cred-1",
        publicKey: "test-key",
        clientDataJson: JSON.stringify({ type: "webauthn.create", challenge }),
      }),
    });
    expect(finished.status).toBe(200);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("queues an account-email notice before expiry and keeps drive unconfigured", async () => {
    const store = createMemoryStore();
    const fetchImpl = vi.fn();
    const app = createApp({
      env,
      fetchImpl,
      store,
      tokenKey: new Uint8Array(32).fill(3),
      sessionWorkspaceId: "ws-login",
      now: () => "2026-11-11T00:00:00.000Z",
    });
    await app.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "ada", accountEmail: "ada@example.com", password: "correct horse" }),
    });
    expect((await app.request("/api/drive/sandbox")).status).toBe(409);
    await store.ensureWorkspace("ws-login");
    const workspace = await store.ensureWorkspace("ws-login");
    workspace.cap = 2;
    const drive = await app.request("/api/drive/sandbox");
    expect(await drive.json()).toMatchObject({
      configured: false,
      scope: "https://www.googleapis.com/auth/drive.file",
      error: "Google Drive is not configured.",
    });
    await app.request("/api/mailboxes/mb-1/credential-health", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expiresAt: "2026-11-11T00:30:00.000Z", status: "active" }),
    });
    const notices = await app.request("/api/notifications");
    const body = (await notices.json()) as { banners: string[]; queued: { channel: string; destination: string }[]; mailboxSend: boolean };
    expect(body.banners[0]).toContain("one hour");
    expect(body.mailboxSend).toBe(false);
    expect(body.queued.some((row) => row.channel === "email" && row.destination === "ada@example.com")).toBe(true);
    expect(body.queued.some((row) => row.destination.includes("mailbox"))).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});