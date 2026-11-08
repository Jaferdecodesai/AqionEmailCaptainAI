import { describe, expect, it } from "vitest";
import { saveProviderDraft } from "../src/drafts/saveDraft";

describe("saveProviderDraft", () => {
  it("calls the provider once, stores no body, and replays the same draft id", async () => {
    const calls: string[] = [];
    const rows: Record<string, string>[] = [];
    const result = await saveProviderDraft(
      {
        createRemoteDraft: async (raw: string) => {
          calls.push(raw);
          return { providerDraftId: "draft-1" };
        },
        findByKey: async (key: string) => rows.find((row) => row.idempotencyKey === key) ?? null,
        insert: async (row: Record<string, string>) => {
          rows.push(row);
        },
      },
      {
        workspaceId: "ws",
        mailboxId: "mb",
        idempotencyKey: "key-1",
        from: "owner@example.com",
        to: ["client@example.com"],
        subject: "Hello",
        text: "Body that must not be stored",
        attachments: [],
        bodyConsentGranted: true,
      },
    );
    expect(result.providerDraftId).toBe("draft-1");
    expect(calls).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain("Body that must not be stored");
    const replay = await saveProviderDraft(
      {
        createRemoteDraft: async () => {
          calls.push("again");
          return { providerDraftId: "draft-2" };
        },
        findByKey: async (key: string) => rows.find((row) => row.idempotencyKey === key) ?? null,
        insert: async () => {
          throw new Error("replay must not insert");
        },
      },
      {
        workspaceId: "ws",
        mailboxId: "mb",
        idempotencyKey: "key-1",
        from: "owner@example.com",
        to: ["client@example.com"],
        subject: "Hello",
        text: "different",
        attachments: [],
        bodyConsentGranted: true,
      },
    );
    expect(replay.providerDraftId).toBe("draft-1");
    expect(calls).toEqual([calls[0]]);
  });
});
