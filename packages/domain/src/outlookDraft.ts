import { OUTLOOK_SCOPES } from "./constants";

export function outlookRequestedScopes(): readonly string[] {
  return OUTLOOK_SCOPES;
}

export function buildOutlookCreateReply(input: { messageId: string }): {
  method: "POST";
  url: string;
  body: Record<string, never>;
} {
  return {
    method: "POST",
    url: `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(input.messageId)}/createReply`,
    body: {},
  };
}

export function buildOutlookNewDraft(input: {
  subject: string;
  to: string[];
  text: string;
}): { method: "POST"; url: string; body: Record<string, unknown> } {
  return {
    method: "POST",
    url: "https://graph.microsoft.com/v1.0/me/messages",
    body: {
      subject: input.subject,
      body: { contentType: "Text", content: input.text },
      toRecipients: input.to.map((address) => ({ emailAddress: { address } })),
    },
  };
}

export function buildOutlookAttachment(input: {
  draftId: string;
  filename: string;
  contentType: string;
  bytes: Uint8Array;
}): { method: "POST"; url: string; body: Record<string, string> } {
  return {
    method: "POST",
    url: `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(input.draftId)}/attachments`,
    body: {
      "@odata.type": "#microsoft.graph.fileAttachment",
      name: input.filename,
      contentType: input.contentType,
      contentBytes: encodeBase64(input.bytes),
    },
  };
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function assertOutlookUrlAllowed(url: string): void {
  const lower = url.toLowerCase();
  if (lower.includes("/send") || lower.includes("sendmail")) {
    throw new Error("outlook send url is forbidden");
  }
}
