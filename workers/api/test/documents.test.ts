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

describe("workspace documents", () => {
  it("saves ciphertext, returns a pdf, and stops at the monthly quota", async () => {
    const store = createMemoryStore();
    const app = createApp({
      env,
      fetchImpl: vi.fn(),
      store,
      tokenKey: new Uint8Array(32).fill(4),
      sessionWorkspaceId: "ws-docs",
      now: () => "2026-11-11T00:00:00.000Z",
    });
    const saved = await app.request("/api/documents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "pdf", title: "Brief", text: "Please review" }),
    });
    expect(saved.status).toBe(200);
    const body = (await saved.json()) as { filename: string; base64: string };
    expect(body.filename).toBe("Brief.pdf");
    expect(atob(body.base64)).toContain("%PDF-1.4");
    const listed = await app.request("/api/documents");
    expect(JSON.stringify(await listed.json())).not.toContain("Please review");
    for (let index = 0; index < 9; index += 1) {
      expect((await app.request("/api/documents", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "docx", title: `Note ${index}`, text: "x" }),
      })).status).toBe(200);
    }
    const blocked = await app.request("/api/documents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "xlsx", title: "Over", text: "x" }),
    });
    expect(blocked.status).toBe(409);
    expect(await blocked.json()).toMatchObject({ error: "doc_quota", limit: 10, message: "Monthly document limit reached." });
    const again = await app.request("/api/documents");
    const listBody = (await again.json()) as { documents: { id: string }[] };
    expect(JSON.stringify(listBody)).not.toContain("Please review");
    const opened = await app.request(`/api/documents/${listBody.documents[0]?.id}`);
    expect(await opened.json()).toMatchObject({ text: "Please review" });
    const edited = await app.request(`/api/documents/${listBody.documents[0]?.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Brief", text: "Edited review" }),
    });
    expect(edited.status).toBe(200);
    const editedBody = (await edited.json()) as { counted?: boolean; base64: string };
    expect(editedBody.counted).toBe(false);
    expect(atob(editedBody.base64)).toContain("%PDF");
  });
});