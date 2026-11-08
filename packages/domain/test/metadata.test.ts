import { describe, expect, it } from "vitest";
import { assertMetadataRow } from "../src/index";

describe("metadata allowlist", () => {
  it("accepts headers and ids", () => {
    expect(() =>
      assertMetadataRow({
        providerMessageId: "m1",
        subject: "Hello",
        fromAddress: "a@example.com",
        toAddresses: ["b@example.com"],
        internalDate: "2026-11-08T00:00:00.000Z",
        labelIds: ["INBOX"],
        size: 100,
        hasAttachments: false,
      }),
    ).not.toThrow();
  });

  it("rejects bodies, snippets, and attachment bytes", () => {
    expect(() => assertMetadataRow({ body: "secret" })).toThrow(/forbidden field body/);
    expect(() => assertMetadataRow({ snippet: "secret" })).toThrow(/forbidden field snippet/);
    expect(() => assertMetadataRow({ attachmentBytes: "aaa" })).toThrow(/forbidden field attachmentBytes/);
  });
});
