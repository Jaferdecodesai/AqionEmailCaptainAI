import {
  OUTLOOK_AUTHORITY,
  OUTLOOK_SCOPE_EXPLANATION,
  OUTLOOK_SCOPES,
  buildOutlookAttachment,
  buildOutlookCreateReply,
  buildOutlookNewDraft,
} from "@emailcapain/domain";
import { assertProviderUrlAllowed, type FetchLike } from "./guard";

export function buildOutlookAuthUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const url = new URL(`${OUTLOOK_AUTHORITY}/oauth2/v2.0/authorize`);
  url.searchParams.set("client_id", input.clientId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("response_mode", "query");
  url.searchParams.set("scope", OUTLOOK_SCOPES.join(" "));
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", input.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export function outlookConsentExplanation(): string {
  return OUTLOOK_SCOPE_EXPLANATION;
}

async function graphFetch(fetchImpl: FetchLike, url: string, accessToken: string, init?: RequestInit): Promise<Response> {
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

export async function outlookCreateReplyDraft(
  fetchImpl: FetchLike,
  accessToken: string,
  messageId: string,
): Promise<{ providerDraftId: string }> {
  const request = buildOutlookCreateReply({ messageId });
  const response = await graphFetch(fetchImpl, request.url, accessToken, {
    method: request.method,
    body: JSON.stringify(request.body),
  });
  if (!response.ok) throw new Error(`outlook reply draft failed: ${response.status}`);
  const json = (await response.json()) as { id?: string };
  if (!json.id) throw new Error("outlook draft id missing");
  return { providerDraftId: json.id };
}

export async function outlookCreateNewDraft(
  fetchImpl: FetchLike,
  accessToken: string,
  draft: { subject: string; to: string[]; text: string },
): Promise<{ providerDraftId: string }> {
  const request = buildOutlookNewDraft(draft);
  const response = await graphFetch(fetchImpl, request.url, accessToken, {
    method: request.method,
    body: JSON.stringify(request.body),
  });
  if (!response.ok) throw new Error(`outlook draft failed: ${response.status}`);
  const json = (await response.json()) as { id?: string };
  if (!json.id) throw new Error("outlook draft id missing");
  return { providerDraftId: json.id };
}

export async function outlookUpdateDraft(
  fetchImpl: FetchLike,
  accessToken: string,
  draftId: string,
  draft: { subject: string; to: string[]; text: string },
): Promise<void> {
  const url = `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(draftId)}`;
  const response = await graphFetch(fetchImpl, url, accessToken, {
    method: "PATCH",
    body: JSON.stringify({
      subject: draft.subject,
      body: { contentType: "Text", content: draft.text },
      toRecipients: draft.to.map((address) => ({ emailAddress: { address } })),
    }),
  });
  if (!response.ok) throw new Error(`outlook draft update failed: ${response.status}`);
}

export async function outlookAddAttachment(
  fetchImpl: FetchLike,
  accessToken: string,
  input: { draftId: string; filename: string; contentType: string; bytes: Uint8Array },
): Promise<void> {
  const request = buildOutlookAttachment(input);
  const response = await graphFetch(fetchImpl, request.url, accessToken, {
    method: request.method,
    body: JSON.stringify(request.body),
  });
  if (!response.ok) throw new Error(`outlook attachment failed: ${response.status}`);
}

export async function outlookTrash(fetchImpl: FetchLike, accessToken: string, messageId: string): Promise<void> {
  const url = `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}/move`;
  const response = await graphFetch(fetchImpl, url, accessToken, {
    method: "POST",
    body: JSON.stringify({ destinationId: "deleteditems" }),
  });
  if (!response.ok) throw new Error(`outlook trash failed: ${response.status}`);
}

export async function outlookUndoTrash(
  fetchImpl: FetchLike,
  accessToken: string,
  messageId: string,
  destinationId: string,
): Promise<void> {
  const url = `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}/move`;
  const response = await graphFetch(fetchImpl, url, accessToken, {
    method: "POST",
    body: JSON.stringify({ destinationId: destinationId || "inbox" }),
  });
  if (!response.ok) throw new Error(`outlook undo failed: ${response.status}`);
}

export type OutlookMetadata = {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  internalDate: string;
  labelIds: string[];
  size: number;
  hasAttachments: boolean;
};

export async function outlookListMetadata(
  fetchImpl: FetchLike,
  accessToken: string,
  deltaLink: string | null,
): Promise<{ fullSyncRequired: boolean; messages: OutlookMetadata[]; nextCursor: string | null }> {
  const select = "id,subject,from,toRecipients,receivedDateTime,conversationId,hasAttachments,parentFolderId";
  const url =
    deltaLink ?? `https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$top=20&$select=${select}`;
  const response = await graphFetch(fetchImpl, url, accessToken);
  if (response.status === 410) return { fullSyncRequired: true, messages: [], nextCursor: null };
  if (!response.ok) throw new Error(`outlook list failed: ${response.status}`);
  const json = (await response.json()) as {
    value?: {
      id: string;
      conversationId?: string;
      subject?: string;
      from?: { emailAddress?: { address?: string } };
      toRecipients?: { emailAddress?: { address?: string } }[];
      receivedDateTime?: string;
      hasAttachments?: boolean;
      parentFolderId?: string;
    }[];
    "@odata.deltaLink"?: string;
  };
  return {
    fullSyncRequired: false,
    messages: (json.value ?? []).map((item) => ({
      id: item.id,
      threadId: item.conversationId ?? item.id,
      subject: item.subject ?? "",
      from: item.from?.emailAddress?.address ?? "",
      to: (item.toRecipients ?? []).map((recipient) => recipient.emailAddress?.address ?? "").filter(Boolean).join(", "),
      internalDate: item.receivedDateTime ?? "",
      labelIds: item.parentFolderId ? [item.parentFolderId] : [],
      size: 0,
      hasAttachments: Boolean(item.hasAttachments),
    })),
    nextCursor: json["@odata.deltaLink"] ?? deltaLink,
  };
}

export async function outlookArchive(fetchImpl: FetchLike, accessToken: string, messageId: string): Promise<{ verified: true; providerStatus: number }> {
  const url = `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}/move`;
  const response = await graphFetch(fetchImpl, url, accessToken, {
    method: "POST",
    body: JSON.stringify({ destinationId: "archive" }),
  });
  if (!response.ok) throw new Error(`outlook archive failed: ${response.status}`);
  return { verified: true, providerStatus: response.status };
}

export async function outlookUndoArchive(
  fetchImpl: FetchLike,
  accessToken: string,
  messageId: string,
  destinationId: string,
): Promise<{ verified: true; providerStatus: number }> {
  const url = `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}/move`;
  const response = await graphFetch(fetchImpl, url, accessToken, {
    method: "POST",
    body: JSON.stringify({ destinationId: destinationId || "inbox" }),
  });
  if (!response.ok) throw new Error(`outlook undo archive failed: ${response.status}`);
  return { verified: true, providerStatus: response.status };
}

export async function outlookMarkRead(fetchImpl: FetchLike, accessToken: string, messageId: string): Promise<{ verified: true; providerStatus: number }> {
  const url = `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(messageId)}`;
  const response = await graphFetch(fetchImpl, url, accessToken, {
    method: "PATCH",
    body: JSON.stringify({ isRead: true }),
  });
  if (!response.ok) throw new Error(`outlook read failed: ${response.status}`);
  return { verified: true, providerStatus: response.status };
}

export function timingSafeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}
