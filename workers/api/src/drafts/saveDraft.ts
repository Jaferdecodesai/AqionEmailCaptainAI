import { buildGmailDraftRaw } from "@emailcapain/domain";

export type DraftDeps = {
  createRemoteDraft: (raw: string) => Promise<{ providerDraftId: string }>;
  findByKey: (key: string) => Promise<Record<string, string> | null>;
  insert: (row: Record<string, string>) => Promise<void>;
};

export type DraftInput = {
  workspaceId: string;
  mailboxId: string;
  idempotencyKey: string;
  from: string;
  to: string[];
  subject: string;
  text: string;
  attachments: { filename: string; contentType: string; bytes: Uint8Array }[];
  bodyConsentGranted: boolean;
};

export async function saveProviderDraft(deps: DraftDeps, input: DraftInput): Promise<{ providerDraftId: string }> {
  if (!input.bodyConsentGranted) throw new Error("body processing consent is required");
  const existing = await deps.findByKey(input.idempotencyKey);
  if (existing?.providerDraftId) return { providerDraftId: existing.providerDraftId };
  const { raw } = buildGmailDraftRaw({
    from: input.from,
    to: input.to,
    subject: input.subject,
    text: input.text,
    attachments: input.attachments,
  });
  const created = await deps.createRemoteDraft(raw);
  await deps.insert({
    location: "provider",
    providerDraftId: created.providerDraftId,
    subject: input.subject,
    toAddresses: input.to.join(","),
    idempotencyKey: input.idempotencyKey,
    workspaceId: input.workspaceId,
    mailboxId: input.mailboxId,
  });
  return { providerDraftId: created.providerDraftId };
}
