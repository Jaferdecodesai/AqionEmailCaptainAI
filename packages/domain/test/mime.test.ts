import { describe, expect, it } from "vitest";
import { buildGmailDraftRaw, encodeBase64Url } from "../src/index";

describe("gmail draft mime", () => {
  it("base64url has no plus, slash, or padding", () => {
    const encoded = encodeBase64Url(new Uint8Array([0xfb, 0xff, 0xbf]));
    expect(encoded).not.toMatch(/[+/=]/);
    expect(encoded).toBe("-_-_");
  });

  it("puts the attachment inside the mime document and the raw field", () => {
    const bytes = new Uint8Array([1, 2, 3, 4]);
    const draft = buildGmailDraftRaw({
      from: "owner@example.com",
      to: ["client@example.com"],
      subject: "Invoice",
      text: "Please review.",
      attachments: [{ filename: "note.txt", contentType: "text/plain", bytes }],
    });
    const mime = new TextDecoder().decode(draft.mime);
    expect(mime).toContain('Content-Disposition: attachment; filename="note.txt"');
    expect(mime).toContain("Please review.");
    expect(draft.raw).toBe(encodeBase64Url(draft.mime));
    expect(draft.raw).not.toMatch(/[+/=]/);
  });

  it("strips header breaks from an attachment filename", () => {
    const { mime } = buildGmailDraftRaw({
      from: "owner@example.com",
      to: ["client@example.com"],
      subject: "Hello",
      text: "See file",
      attachments: [{ filename: "brief.pdf\r\nBcc: evil@example.com", contentType: "application/pdf", bytes: new Uint8Array([65]) }],
    });
    const text = new TextDecoder().decode(mime);
    expect(text).toContain('filename="brief.pdf"');
    expect(text).not.toContain("Bcc:");
  });

  it("strips header breaks from the subject", () => {
    const draft = buildGmailDraftRaw({
      from: "owner@example.com",
      to: ["client@example.com"],
      subject: "Hello\r\nBcc: attacker@example.com",
      text: "Please review.",
      attachments: [],
    });
    const mime = new TextDecoder().decode(draft.mime);
    expect(mime).not.toMatch(/^Bcc:/m);
    expect(mime).toContain("Subject: Hello Bcc: attacker@example.com");
  });
});
