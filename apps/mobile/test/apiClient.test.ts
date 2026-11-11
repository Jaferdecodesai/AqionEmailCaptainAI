import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { OAUTH_UNCONFIGURED_COPY, SIGN_IN_UNCONFIGURED_COPY } from "@emailcapain/domain";
import { loadWorkspace, saveProviderDraftRequest, unconfiguredWorkspace } from "../src/api/client";

const here = dirname(fileURLToPath(import.meta.url));

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("mobile api client", () => {
  it("uses an empty config-required snapshot instead of sample rows", async () => {
    const seen: string[] = [];
    const snapshot = await loadWorkspace(async (url) => {
      seen.push(String(url));
      if (String(url).endsWith("/api/session")) return json({ error: SIGN_IN_UNCONFIGURED_COPY }, 409);
      if (String(url).endsWith("/api/billing")) return json({ banner: "AED 50" });
      return json({ error: SIGN_IN_UNCONFIGURED_COPY }, 409);
    });
    expect(snapshot).toEqual(unconfiguredWorkspace());
    expect(snapshot.messages).toEqual([]);
    expect(snapshot.reminders).toEqual([]);
    expect(snapshot.notices).toContain(SIGN_IN_UNCONFIGURED_COPY);
    expect(snapshot.notices).toContain(OAUTH_UNCONFIGURED_COPY);
    expect(JSON.stringify(snapshot)).not.toMatch(/Lease renewal|Invoice 104|a@contoso.com|Call the client/);
    expect(seen.some((url) => url.endsWith("/api/mailboxes"))).toBe(false);
  });

  it("keeps subjects returned by the workspace api and posts a provider draft", async () => {
    const calls: { method: string; path: string; body: string }[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", path: String(url), body: String(init?.body ?? "") });
      if (String(url).endsWith("/api/session")) return json({ workspaceId: "ws", auth: "dev" });
      if (String(url).endsWith("/api/billing")) return json({ banner: "AED 50" });
      if (String(url).endsWith("/api/mailboxes")) {
        return json({
          oauthMode: "configured",
          mailboxes: [{ id: "mb", provider: "gmail", connectionState: "connected", emailAddress: "owner@example.com" }],
        });
      }
      if (String(url).endsWith("/api/reminders")) return json({ reminders: [] });
      if (String(url).endsWith("/api/consent")) return json({ granted: true });
      if (String(url).endsWith("/messages")) {
        return json({ messages: [{ id: "m1", providerMessageId: "m1", subject: "From the mailbox", labelState: "suggestion" }] });
      }
      if (String(url).endsWith("/drafts")) return json({ providerDraftId: "draft-9", location: "provider" });
      return json({ error: "missing" }, 404);
    };
    const snapshot = await loadWorkspace(fetchImpl);
    expect(snapshot.messages.map((message) => message.subject)).toEqual(["From the mailbox"]);
    expect(snapshot.reminders).toEqual([]);
    expect(snapshot.notices).toContain("No reminders yet.");
    await saveProviderDraftRequest(fetchImpl, {
      mailboxId: "mb",
      from: "owner@example.com",
      to: ["client@example.com"],
      subject: "Hello",
      text: "On device only until save",
      idempotencyKey: "mobile-key",
    });
    expect(calls.some((call) => call.method === "POST" && call.path.endsWith("/api/mailboxes/mb/drafts"))).toBe(true);
    expect(calls.some((call) => call.body.includes("On device only until save"))).toBe(true);
    expect(calls.some((call) => /\/send/i.test(call.path))).toBe(false);
    const withDocument = await saveProviderDraftRequest(fetchImpl, {
      mailboxId: "mb",
      from: "owner@example.com",
      to: ["sender@example.com"],
      subject: "Brief",
      text: "Attached",
      idempotencyKey: "mobile-doc",
      threadId: "t1",
      attachments: [{ filename: "brief.pdf", contentType: "application/pdf", base64: "Yg==" }],
    });
    expect(withDocument.providerDraftId).toBe("draft-9");
    const posted = calls.find((call) => call.body.includes("brief.pdf"));
    expect(posted?.body).toContain("sender@example.com");
    expect(posted?.body).toContain("Yg==");
    expect(posted?.path).not.toMatch(/\/send/i);
  });

  it("does not ship sample reminder rows in the screen module", () => {
    const reminders = readFileSync(join(here, "../app/reminders.tsx"), "utf8");
    const triage = readFileSync(join(here, "../app/triage.tsx"), "utf8");
    expect(reminders).not.toContain('status: "scheduled"');
    expect(reminders).not.toContain('status: "pending"');
    expect(triage).not.toContain("Lease");
    expect(triage).toContain("loadWorkspace");
    expect(reminders).toContain("loadWorkspace");
  });
});
