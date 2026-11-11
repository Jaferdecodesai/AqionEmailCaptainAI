import { describe, expect, it, vi } from "vitest";
import { decryptRefreshToken } from "../src/crypto/tokens";
import { createApp } from "../src/http/app";
import { createMemoryStore } from "../src/http/store";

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
    const app = createApp({ env, fetchImpl, store, tokenKey, sessionWorkspaceId: "ws-imap" });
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
});