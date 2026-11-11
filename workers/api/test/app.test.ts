import { describe, expect, it } from "vitest";
import { API_ROUTES, assertNoSendRoute } from "@emailcapain/domain";
import { createApp } from "../src/http/app";

describe("http app", () => {
  it("registers the closed route list and refuses a send path", async () => {
    const app = createApp({
      env: { OAUTH_MODE: "unconfigured", AUTH_MODE: "dev", ENVIRONMENT: "test", SELF_SERVE_CAP_CHANGES: "false" },
    });
    assertNoSendRoute(API_ROUTES);
    const health = await app.request("/api/health");
    expect(health.status).toBe(200);
    const send = await app.request("/api/messages/send", { method: "POST" });
    expect(send.status).toBe(404);
    const gmail = await app.request("/api/mailboxes/gmail/start", { method: "POST" });
    expect(gmail.status).toBe(409);
    expect(await gmail.json()).toEqual({ error: "Provider connection is not configured." });
  });

  it("does not report a charge", async () => {
    const app = createApp({
      env: { OAUTH_MODE: "unconfigured", AUTH_MODE: "unconfigured", ENVIRONMENT: "preview" },
    });
    const billing = await app.request("/api/billing");
    const body = (await billing.json()) as { charged: boolean; billingPeriod: string };
    expect(body.charged).toBe(false);
    expect(body.billingPeriod).toBe("unconfirmed");
  });

  it("answers a public session without a conflict and queues a waitlist without emailing", async () => {
    const app = createApp({
      env: { OAUTH_MODE: "unconfigured", AUTH_MODE: "unconfigured", ENVIRONMENT: "preview" },
    });
    const session = await app.request("/api/session");
    expect(session.status).toBe(200);
    expect(await session.json()).toEqual({ configured: false, auth: "unconfigured" });
    expect(session.headers.get("set-cookie")).toBeNull();
    const joined = await app.request("/api/waitlist", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "ada@example.com" }),
    });
    expect(joined.status).toBe(200);
    expect(await joined.json()).toEqual({ queued: true, emailed: false });
  });
});
