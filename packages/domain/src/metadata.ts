const FORBIDDEN = new Set([
  "body",
  "snippet",
  "html",
  "textBody",
  "attachmentBytes",
  "rawMime",
  "refreshToken",
]);

export function assertMetadataRow(row: Record<string, unknown>): void {
  for (const key of Object.keys(row)) {
    if (FORBIDDEN.has(key)) throw new Error(`forbidden field ${key}`);
  }
}
