export function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function wrapBase64(bytes: Uint8Array): string {
  return encodeBase64(bytes).replace(/(.{76})/g, "$1\r\n");
}

/** Strip CR/LF so a subject cannot become a second header. */
export function headerValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 255);
}

export function buildGmailDraftRaw(input: {
  from: string;
  to: string[];
  subject: string;
  text: string;
  attachments: { filename: string; contentType: string; bytes: Uint8Array }[];
  replyTo?: string[];
  inReplyTo?: string;
  references?: string[];
}): { raw: string; mime: Uint8Array } {
  const boundary = "emailcapain-boundary";
  const parts = [
    `From: ${headerValue(input.from)}`,
    `To: ${input.to.map(headerValue).join(", ")}`,
    `Subject: ${headerValue(input.subject)}`,
    ...(input.replyTo && input.replyTo.length > 0 ? [`Reply-To: ${input.replyTo.map(headerValue).join(", ")}`] : []),
    ...(input.inReplyTo ? [`In-Reply-To: ${headerValue(input.inReplyTo)}`] : []),
    ...(input.references && input.references.length > 0 ? [`References: ${input.references.map(headerValue).join(" ")}`] : []),
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "",
    input.text,
  ];
  for (const attachment of input.attachments) {
    parts.push(
      `--${boundary}`,
      `Content-Type: ${attachment.contentType}`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${attachment.filename}"`,
      "",
      wrapBase64(attachment.bytes),
    );
  }
  parts.push(`--${boundary}--`, "");
  const mime = new TextEncoder().encode(parts.join("\r\n"));
  return { mime, raw: encodeBase64Url(mime) };
}
