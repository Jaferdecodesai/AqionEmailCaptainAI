import { describe, expect, it } from "vitest";
import { createApp } from "../src/http/app";

describe("workspace isolation", () => {
  it("returns 404 for a mailbox in another workspace", async () => {
    const app = createApp({
      env: { OAUTH_MODE: "unconfigured", AUTH_MODE: "dev", ENVIRONMENT: "test", SELF_SERVE_CAP_CHANGES: "false" },
      sessionWorkspaceId: "ws-a",
      mailboxes: [{ id: "mb-b", workspaceId: "ws-b" }],
    });
    const response = await app.request("/api/mailboxes/mb-b/messages");
    expect(response.status).toBe(404);
  });
});
