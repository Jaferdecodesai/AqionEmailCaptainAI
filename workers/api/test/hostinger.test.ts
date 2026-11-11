import { describe, expect, it, vi } from "vitest";
import { imapPreset } from "@emailcapain/domain";
import { createApp } from "../src/http/app";
import { createMemoryStore } from "../src/http/store";
import type { ImapSession } from "../src/providers/imapWire";

const env = {
  OAUTH_MODE: "unconfigured",
  AUTH_MODE: "dev",
  ENVIRONMENT: "test",
  SELF_SERVE_CAP_CHANGES: "false",
  AI_DRAFTS_ENABLED: "false",
};

function scripted(): ImapSession {
  return {
    async login() {
      return { ok: true };
    },
    async append(input) {
      const { buildImapAppend } = await import("@emailcapain/domain");
      return { ok: true, uid: "hostinger-draft", command: buildImapAppend({ folder: input.folder, raw: input.raw }).command };
    },
  };
}

describe("hostinger imap", () => {
  it("uses the Hostinger IMAP preset and does not call the network", async () => {
    expect(imapPreset("hostinger")).toMatchObject({ host: "imap.hostinger.com", port: 993, tls: true });
    const fetchImpl = vi.fn();
    const app = createApp({
      env,
      fetchImpl,
      store: createMemoryStore(),
      tokenKey: new Uint8Array(32).fill(9),
      sessionWorkspaceId: "ws-host",
      imapSession: scripted(),
    });
    const response = await app.request("/api/mailboxes/imap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: "hostinger", emailAddress: "a@example.com", appPassword: "mailbox-secret" }),
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ provider: "hostinger", port: 993, tls: true, passwordStored: false });
    expect(JSON.stringify(body)).not.toContain("mailbox-secret");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
