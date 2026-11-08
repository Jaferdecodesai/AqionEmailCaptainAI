import { describe, expect, it } from "vitest";
import { buildOutlookAttachment, buildOutlookCreateReply, outlookRequestedScopes } from "../src/index";

describe("outlook draft", () => {
  it("creates a reply draft and an attachment without a send url", () => {
    const reply = buildOutlookCreateReply({ messageId: "AAMkAG1" });
    expect(reply.method).toBe("POST");
    expect(reply.url).toBe("https://graph.microsoft.com/v1.0/me/messages/AAMkAG1/createReply");
    expect(reply.url.toLowerCase()).not.toContain("send");
    const attachment = buildOutlookAttachment({
      draftId: "draft-1",
      filename: "note.txt",
      contentType: "text/plain",
      bytes: new Uint8Array([65]),
    });
    expect(attachment.url).toBe("https://graph.microsoft.com/v1.0/me/messages/draft-1/attachments");
    expect(attachment.body["@odata.type"]).toBe("#microsoft.graph.fileAttachment");
    expect(outlookRequestedScopes()).not.toContain("Mail.Send");
  });
});
