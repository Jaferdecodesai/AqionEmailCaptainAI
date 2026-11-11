import { describe, expect, it } from "vitest";
import { assertSmtpProbe, buildImapAppend, imapPreset, smtpProbeCommands } from "../src/index";

describe("imap providers", () => {
  it("gives each provider its own app-password instructions", () => {
    expect(imapPreset("yahoo")?.instructions).toContain("Yahoo");
    expect(imapPreset("icloud")?.host).toBe("imap.mail.me.com");
    expect(imapPreset("zoho")?.instructions).toContain("application-specific password");
    expect(imapPreset("aol")?.host).toBe("imap.aol.com");
    expect(imapPreset("hostinger")).toMatchObject({ host: "imap.hostinger.com", port: 993, tls: true, draftsFolder: "Drafts" });
    expect(imapPreset("imap")?.instructions).toContain("never used to send");
    expect(imapPreset("gmail")).toBeNull();
  });

  it("appends a draft and probes smtp without a send command", () => {
    const append = buildImapAppend({ folder: "Drafts", raw: "Subject: Hello\r\n\r\nBody" });
    expect(append.command).toBe(`APPEND "Drafts" (\\Draft) {${append.bytes}}`);
    expect(append.command.toLowerCase()).not.toContain("send");
    expect(() => assertSmtpProbe(smtpProbeCommands())).not.toThrow();
    expect(() => assertSmtpProbe(["EHLO x", "MAIL FROM:<a@b.c>"])).toThrow(/smtp send is forbidden/);
  });
});