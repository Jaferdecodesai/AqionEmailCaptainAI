import { describe, expect, it } from "vitest";
import { saveProviderDraft } from "../src/drafts/saveDraft";

describe("consent gate", () => {
  it("does not call the provider when body consent is missing", async () => {
    const calls: string[] = [];
    await expect(
      saveProviderDraft(
        {
          createRemoteDraft: async (raw: string) => {
            calls.push(raw);
            return { providerDraftId: "draft-1" };
          },
          findByKey: async () => null,
          insert: async () => {
            throw new Error("must not insert");
          },
        },
        {
          workspaceId: "ws",
          mailboxId: "mb",
          idempotencyKey: "key-2",
          from: "owner@example.com",
          to: ["client@example.com"],
          subject: "Hello",
          text: "Body",
          attachments: [],
          bodyConsentGranted: false,
        },
      ),
    ).rejects.toThrow(/consent/);
    expect(calls).toEqual([]);
  });
});
