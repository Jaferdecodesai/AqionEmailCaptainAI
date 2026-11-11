import { describe, expect, it } from "vitest";
import type { FetchLike } from "../src/providers/guard";
import { buildGmailAuthUrl, gmailCreateDraft, gmailListMetadata, gmailTrash, gmailUndoTrash } from "../src/providers/gmail";
import { buildOutlookAuthUrl, outlookAddAttachment, outlookCreateReplyDraft } from "../src/providers/outlook";

function recorder(handler: (url: string) => Response): { fetchImpl: FetchLike; urls: string[] } {
  const urls: string[] = [];
  const fetchImpl: FetchLike = async (url) => {
    urls.push(url);
    return handler(url);
  };
  return { fetchImpl, urls };
}

describe("provider adapters", () => {
  it("builds gmail and outlook consent urls without a send scope", () => {
    const gmail = buildGmailAuthUrl({
      clientId: "google-client",
      redirectUri: "https://example.com/api/mailboxes/gmail/callback",
      state: "state",
      codeChallenge: "challenge",
    });
    expect(gmail).toContain("gmail.modify");
    expect(gmail).not.toContain("mail.google.com");
    const outlook = buildOutlookAuthUrl({
      clientId: "ms-client",
      redirectUri: "https://example.com/api/mailboxes/outlook/callback",
      state: "state",
      codeChallenge: "challenge",
    });
    expect(outlook).toContain("Mail.ReadWrite");
    expect(outlook).not.toContain("Mail.Send");
    expect(outlook).toContain("login.microsoftonline.com/common");
  });

  it("posts a gmail draft and never calls a send url", async () => {
    const { fetchImpl, urls } = recorder(() => new Response(JSON.stringify({ id: "draft-9" }), { status: 200 }));
    const result = await gmailCreateDraft(fetchImpl, "access", {
      from: "owner@example.com",
      to: ["client@example.com"],
      subject: "Hello",
      text: "Review this",
      attachments: [{ filename: "note.txt", contentType: "text/plain", bytes: new Uint8Array([65]) }],
    });
    expect(result.providerDraftId).toBe("draft-9");
    expect(urls[0]).toBe("https://gmail.googleapis.com/gmail/v1/users/me/drafts");
    expect(urls.join(" ").toLowerCase()).not.toContain("/send");
  });

  it("trashes and restores with label modify, and treats history 404 as a full sync", async () => {
    const { fetchImpl, urls } = recorder((url) =>
      url.includes("/history") ? new Response("missing", { status: 404 }) : new Response("{}", { status: 200 }),
    );
    await gmailTrash(fetchImpl, "access", "m1", ["INBOX"]);
    await gmailUndoTrash(fetchImpl, "access", "m1", ["INBOX"]);
    const history = await gmailListMetadata(fetchImpl, "access", "100");
    expect(history.fullSyncRequired).toBe(true);
    expect(urls.join(" ")).not.toMatch(/\/send/);
  });

  it("reads new and relabelled gmail messages from history records", async () => {
    const { fetchImpl } = recorder(
      () =>
        new Response(
          JSON.stringify({
            historyId: "201",
            history: [
              { messagesAdded: [{ message: { id: "added-1" } }] },
              { labelsAdded: [{ message: { id: "labelled-2" } }] },
            ],
          }),
          { status: 200 },
        ),
    );
    const history = await gmailListMetadata(fetchImpl, "access", "200");
    expect(history.fullSyncRequired).toBe(false);
    expect(history.messages.map((message) => message.id)).toEqual(["added-1", "labelled-2"]);
    expect(history.nextCursor).toBe("201");
  });

  it("creates an outlook reply draft and attachment without sendMail", async () => {
    const { fetchImpl, urls } = recorder(() => new Response(JSON.stringify({ id: "outlook-draft" }), { status: 201 }));
    const draft = await outlookCreateReplyDraft(fetchImpl, "access", "AAMkAG1");
    await outlookAddAttachment(fetchImpl, "access", {
      draftId: draft.providerDraftId,
      filename: "note.txt",
      contentType: "text/plain",
      bytes: new Uint8Array([65]),
    });
    expect(urls[0]).toContain("/createReply");
    expect(urls[1]).toContain("/attachments");
    expect(urls.join(" ").toLowerCase()).not.toContain("sendmail");
    expect(urls.join(" ").toLowerCase()).not.toContain("/send");
  });
});
