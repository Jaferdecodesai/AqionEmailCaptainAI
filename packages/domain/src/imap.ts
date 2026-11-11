export type ImapProviderId = "yahoo" | "icloud" | "zoho" | "aol" | "hostinger" | "imap";

export type ImapPreset = {
  provider: ImapProviderId;
  host: string;
  port: number;
  tls: true;
  smtpHost: string;
  smtpPort: number;
  draftsFolder: string;
  instructions: string;
};

export const IMAP_PRESETS: Record<ImapProviderId, ImapPreset> = {
  yahoo: {
    provider: "yahoo",
    host: "imap.mail.yahoo.com",
    port: 993,
    tls: true,
    smtpHost: "smtp.mail.yahoo.com",
    smtpPort: 465,
    draftsFolder: "Draft",
    instructions:
      "In Yahoo Account Security, create an app password and paste that password here. Do not use your Yahoo account password. Yahoo IMAP is imap.mail.yahoo.com port 993.",
  },
  icloud: {
    provider: "icloud",
    host: "imap.mail.me.com",
    port: 993,
    tls: true,
    smtpHost: "smtp.mail.me.com",
    smtpPort: 587,
    draftsFolder: "Drafts",
    instructions:
      "On appleid.apple.com, turn on an app-specific password for Mail and paste that password here. Do not use your Apple ID password. iCloud IMAP is imap.mail.me.com port 993.",
  },
  zoho: {
    provider: "zoho",
    host: "imap.zoho.com",
    port: 993,
    tls: true,
    smtpHost: "smtp.zoho.com",
    smtpPort: 465,
    draftsFolder: "Drafts",
    instructions:
      "In Zoho Mail, enable IMAP and create an application-specific password. Paste that password here. The default host is imap.zoho.com port 993. Use the regional host Zoho shows if your account is not on zoho.com.",
  },
  aol: {
    provider: "aol",
    host: "imap.aol.com",
    port: 993,
    tls: true,
    smtpHost: "smtp.aol.com",
    smtpPort: 465,
    draftsFolder: "Drafts",
    instructions:
      "In AOL Account Security, create an app password and paste that password here. Do not use your AOL account password. AOL IMAP is imap.aol.com port 993.",
  },
  hostinger: {
    provider: "hostinger",
    host: "imap.hostinger.com",
    port: 993,
    tls: true,
    smtpHost: "smtp.hostinger.com",
    smtpPort: 465,
    draftsFolder: "Drafts",
    instructions:
      "In hPanel, open Emails and use that mailbox password. Hostinger does not issue a separate app password. IMAP is imap.hostinger.com port 993 with TLS. The password is stored only as server-side ciphertext. SMTP is never used to send.",
  },
  imap: {
    provider: "imap",
    host: "",
    port: 993,
    tls: true,
    smtpHost: "",
    smtpPort: 465,
    draftsFolder: "Drafts",
    instructions:
      "Create an app password with your mail provider and enter the IMAP host they publish. EmailCaptain AI stores that password only as server-side ciphertext. SMTP is used to check the login and is never used to send.",
  },
};

export function imapPreset(provider: string): ImapPreset | null {
  if (provider === "yahoo" || provider === "icloud" || provider === "zoho" || provider === "aol" || provider === "hostinger" || provider === "imap") {
    return IMAP_PRESETS[provider];
  }
  return null;
}

export function buildImapAppend(input: { folder: string; raw: string }): { command: string; bytes: number } {
  const folder = input.folder.replace(/[\r\n"]/g, "").trim() || "Drafts";
  const bytes = new TextEncoder().encode(input.raw).byteLength;
  return { command: `APPEND "${folder}" (\\Draft) {${bytes}}`, bytes };
}

export function smtpProbeCommands(): string[] {
  return ["EHLO emailcaptain.ai", "AUTH LOGIN"];
}

export function assertSmtpProbe(commands: string[]): void {
  const joined = commands.join("\n").toUpperCase();
  if (/\bMAIL FROM\b|\bRCPT TO\b|\bDATA\b/.test(joined)) {
    throw new Error("smtp send is forbidden");
  }
}
