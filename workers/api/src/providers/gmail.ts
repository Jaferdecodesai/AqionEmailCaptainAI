import {
  GMAIL_IDENTITY_SCOPES,
  GMAIL_MAIL_SCOPE,
  GMAIL_SCOPE_EXPLANATION,
  buildGmailDraftRaw,
} from "@emailcapain/domain";
import { assertProviderUrlAllowed, type FetchLike } from "./guard";

const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";

export function gmailScopes(): string[] {
  return [...GMAIL_IDENTITY_SCOPES, GMAIL_MAIL_SCOPE];
}

export function buildGmailAuthUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", gmailScopes().join(" "));
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", input.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  return url.toString();
}

export function gmailConsentExplanation(): string {
  return GMAIL_SCOPE_EXPLANATION;
}

async function gmailFetch(fetchImpl: FetchLike, url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  assertProviderUrlAllowed(url);
  return fetchImpl(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

export async function gmailCreateDraft(
  fetchImpl: FetchLike,
  accessToken: string,
  draft: {
    from: string;
    to: string[];
    subject: string;
    text: string;
    attachments: { filename: string; contentType: string; bytes: Uint8Array }[];
    replyTo?: string[];
    inReplyTo?: string;
    references?: string[];
    threadId?: string;
  },
): Promise<{ providerDraftId: string }> {
  const { raw } = buildGmailDraftRaw(draft);
  const url = `${GMAIL}/drafts`;
  const response = await gmailFetch(fetchImpl, url, accessToken, {
    method: "POST",
    body: JSON.stringify({ message: { raw, ...(draft.threadId ? { threadId: draft.threadId } : {}) } }),
  });
  if (!response.ok) throw new Error(`gmail draft failed: ${response.status}`);
  const json = (await response.json()) as { id?: string };
  if (!json.id) throw new Error("gmail draft id missing");
  return { providerDraftId: json.id };
}

export async function gmailTrash(
  fetchImpl: FetchLike,
  accessToken: string,
  providerMessageId: string,
  previousLabelIds: string[],
): Promise<{ previousLabelIds: string[] }> {
  const url = `${GMAIL}/messages/${encodeURIComponent(providerMessageId)}/modify`;
  const response = await gmailFetch(fetchImpl, url, accessToken, {
    method: "POST",
    body: JSON.stringify({ addLabelIds: ["TRASH"] }),
  });
  if (!response.ok) throw new Error(`gmail trash failed: ${response.status}`);
  return { previousLabelIds };
}

export async function gmailUndoTrash(
  fetchImpl: FetchLike,
  accessToken: string,
  providerMessageId: string,
  previousLabelIds: string[],
): Promise<void> {
  const url = `${GMAIL}/messages/${encodeURIComponent(providerMessageId)}/modify`;
  const response = await gmailFetch(fetchImpl, url, accessToken, {
    method: "POST",
    body: JSON.stringify({
      removeLabelIds: ["TRASH"],
      addLabelIds: previousLabelIds.filter((label) => label !== "TRASH"),
    }),
  });
  if (!response.ok) throw new Error(`gmail undo failed: ${response.status}`);
}

export async function gmailReadMetadata(
  fetchImpl: FetchLike,
  accessToken: string,
  messageId: string,
): Promise<{
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  internalDate: string;
  labelIds: string[];
  size: number;
  hasAttachments: boolean;
}> {
  const url = `${GMAIL}/messages/${encodeURIComponent(messageId)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Cc&metadataHeaders=Date`;
  const response = await gmailFetch(fetchImpl, url, accessToken);
  if (!response.ok) throw new Error(`gmail metadata failed: ${response.status}`);
  const json = (await response.json()) as {
    id?: string;
    threadId?: string;
    labelIds?: string[];
    internalDate?: string;
    sizeEstimate?: number;
    payload?: { headers?: { name: string; value: string }[]; parts?: { filename?: string }[] };
  };
  const headers = json.payload?.headers ?? [];
  const header = (name: string) => headers.find((item) => item.name.toLowerCase() === name.toLowerCase())?.value ?? "";
  return {
    id: json.id ?? messageId,
    threadId: json.threadId ?? messageId,
    subject: header("Subject"),
    from: header("From"),
    to: header("To"),
    internalDate: json.internalDate ?? "",
    labelIds: json.labelIds ?? [],
    size: json.sizeEstimate ?? 0,
    hasAttachments: Boolean(json.payload?.parts?.some((part) => part.filename)),
  };
}

export async function gmailListMetadata(
  fetchImpl: FetchLike,
  accessToken: string,
  cursor: string | null,
): Promise<{ fullSyncRequired: boolean; messages: { id: string; historyId?: string }[]; nextCursor: string | null }> {
  if (!cursor) {
    const url = `${GMAIL}/messages?maxResults=20&format=metadata`;
    const response = await gmailFetch(fetchImpl, url, accessToken);
    if (!response.ok) throw new Error(`gmail list failed: ${response.status}`);
    const json = (await response.json()) as { messages?: { id: string }[]; historyId?: string };
    return { fullSyncRequired: false, messages: json.messages ?? [], nextCursor: json.historyId ?? null };
  }
  const url = `${GMAIL}/history?startHistoryId=${encodeURIComponent(cursor)}`;
  const response = await gmailFetch(fetchImpl, url, accessToken);
  if (response.status === 404) return { fullSyncRequired: true, messages: [], nextCursor: null };
  if (!response.ok) throw new Error(`gmail history failed: ${response.status}`);
  const json = (await response.json()) as {
    history?: {
      messages?: { id?: string }[];
      messagesAdded?: { message?: { id?: string } }[];
      labelsAdded?: { message?: { id?: string } }[];
      labelsRemoved?: { message?: { id?: string } }[];
    }[];
    historyId?: string;
  };
  const seen = new Set<string>();
  const messages: { id: string }[] = [];
  const push = (id?: string) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    messages.push({ id });
  };
  for (const entry of json.history ?? []) {
    for (const message of entry.messages ?? []) push(message.id);
    for (const added of entry.messagesAdded ?? []) push(added.message?.id);
    for (const labelled of entry.labelsAdded ?? []) push(labelled.message?.id);
    for (const labelled of entry.labelsRemoved ?? []) push(labelled.message?.id);
  }
  return { fullSyncRequired: false, messages, nextCursor: json.historyId ?? cursor };
}

export async function gmailArchive(fetchImpl: FetchLike, accessToken: string, providerMessageId: string): Promise<{ verified: true; providerStatus: number }> {
  const url = `${GMAIL}/messages/${encodeURIComponent(providerMessageId)}/modify`;
  const response = await gmailFetch(fetchImpl, url, accessToken, {
    method: "POST",
    body: JSON.stringify({ removeLabelIds: ["INBOX"] }),
  });
  if (!response.ok) throw new Error(`gmail archive failed: ${response.status}`);
  return { verified: true, providerStatus: response.status };
}

export async function gmailUndoArchive(fetchImpl: FetchLike, accessToken: string, providerMessageId: string): Promise<{ verified: true; providerStatus: number }> {
  const url = `${GMAIL}/messages/${encodeURIComponent(providerMessageId)}/modify`;
  const response = await gmailFetch(fetchImpl, url, accessToken, {
    method: "POST",
    body: JSON.stringify({ addLabelIds: ["INBOX"] }),
  });
  if (!response.ok) throw new Error(`gmail undo archive failed: ${response.status}`);
  return { verified: true, providerStatus: response.status };
}

export async function gmailMarkRead(fetchImpl: FetchLike, accessToken: string, providerMessageId: string): Promise<{ verified: true; providerStatus: number }> {
  const url = `${GMAIL}/messages/${encodeURIComponent(providerMessageId)}/modify`;
  const response = await gmailFetch(fetchImpl, url, accessToken, {
    method: "POST",
    body: JSON.stringify({ removeLabelIds: ["UNREAD"] }),
  });
  if (!response.ok) throw new Error(`gmail read failed: ${response.status}`);
  return { verified: true, providerStatus: response.status };
}
