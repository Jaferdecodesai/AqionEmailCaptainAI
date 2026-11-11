export function historyExpired(status: number): boolean {
  return status === 404;
}

export function nextCursor(input: { previous: string | null; incoming: string }): string {
  return input.incoming;
}

export type IngestJob = {
  provider: "gmail" | "outlook";
  mailboxId: string;
  notificationId: string;
};

export function assertIngestJob(job: IngestJob): void {
  const record = job as IngestJob & { body?: unknown };
  if ("body" in record) throw new Error("ingest job must not carry a message body");
}
