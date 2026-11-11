import {
  HOSTINGER_DEFERRED_COPY,
  OAUTH_UNCONFIGURED_COPY,
  SIGN_IN_UNCONFIGURED_COPY,
} from "@emailcapain/domain";

export type MailboxSnapshot = {
  id?: string;
  provider: "gmail" | "outlook" | "hostinger" | "yahoo" | "icloud" | "zoho" | "aol" | "imap";
  connectionState: string;
  emailAddress: string;
};

export type MessageSnapshot = {
  id: string;
  providerMessageId?: string;
  subject: string;
  labelState: "suggestion" | "applied" | null;
};

export type ReminderSnapshot = {
  id: string;
  note: string;
  status: "pending" | "scheduled" | "completed" | "cancelled";
  scheduledFor?: string | null;
};

export type WorkspaceSnapshot = {
  authConfigured: boolean;
  oauthMode: "configured" | "unconfigured";
  notices: string[];
  mailboxes: MailboxSnapshot[];
  messages: MessageSnapshot[];
  reminders: ReminderSnapshot[];
  assistanceEnabled: false;
  providerDraftId: string | null;
  bodyConsentGranted: boolean;
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function unconfiguredWorkspace(): WorkspaceSnapshot {
  return {
    authConfigured: false,
    oauthMode: "unconfigured",
    notices: [
      SIGN_IN_UNCONFIGURED_COPY,
      OAUTH_UNCONFIGURED_COPY,
      HOSTINGER_DEFERRED_COPY,
      "No messages in this workspace.",
      "No reminders yet.",
    ],
    mailboxes: [
      { provider: "gmail", connectionState: "unconfigured", emailAddress: "" },
      { provider: "outlook", connectionState: "unconfigured", emailAddress: "" },
      { provider: "hostinger", connectionState: "deferred", emailAddress: "" },
    ],
    messages: [],
    reminders: [],
    assistanceEnabled: false,
    providerDraftId: null,
    bodyConsentGranted: false,
  };
}

export async function loadWorkspace(fetchImpl: FetchLike): Promise<WorkspaceSnapshot> {
  const session = await fetchImpl("/api/session", { credentials: "same-origin" });
  if (!session.ok) return unconfiguredWorkspace();
  const sessionBody = (await session.json()) as { workspaceId?: string; configured?: boolean };
  if (sessionBody.configured === false || !sessionBody.workspaceId) return unconfiguredWorkspace();
  const [mailboxesResponse, remindersResponse, consentResponse] = await Promise.all([
    fetchImpl("/api/mailboxes", { credentials: "same-origin" }),
    fetchImpl("/api/reminders", { credentials: "same-origin" }),
    fetchImpl("/api/consent", { credentials: "same-origin" }),
  ]);
  if (!mailboxesResponse.ok) return unconfiguredWorkspace();
  const mailboxBody = (await mailboxesResponse.json()) as {
    oauthMode?: "configured" | "unconfigured";
    mailboxes?: MailboxSnapshot[];
  };
  const reminderBody = remindersResponse.ok
    ? ((await remindersResponse.json()) as { reminders?: ReminderSnapshot[] })
    : { reminders: [] };
  const consentBody = consentResponse.ok ? ((await consentResponse.json()) as { granted?: boolean }) : { granted: false };
  const mailboxes = mailboxBody.mailboxes ?? [];
  const connected = mailboxes.find((mailbox) => mailbox.connectionState === "connected" && mailbox.id && mailbox.provider !== "hostinger");
  let messages: MessageSnapshot[] = [];
  if (connected?.id) {
    const messagesResponse = await fetchImpl(`/api/mailboxes/${connected.id}/messages`, { credentials: "same-origin" });
    if (messagesResponse.ok) {
      const body = (await messagesResponse.json()) as { messages?: MessageSnapshot[] };
      messages = body.messages ?? [];
    }
  }
  const reminders = reminderBody.reminders ?? [];
  const notices = [
    mailboxBody.oauthMode === "configured" ? "" : OAUTH_UNCONFIGURED_COPY,
    messages.length === 0 ? "No messages in this workspace." : "",
    reminders.length === 0 ? "No reminders yet." : "",
  ].filter((notice) => notice.length > 0);
  return {
    authConfigured: true,
    oauthMode: mailboxBody.oauthMode === "configured" ? "configured" : "unconfigured",
    notices,
    mailboxes,
    messages,
    reminders,
    assistanceEnabled: false,
    providerDraftId: null,
    bodyConsentGranted: Boolean(consentBody.granted),
  };
}

export async function saveProviderDraftRequest(
  fetchImpl: FetchLike,
  input: {
    mailboxId: string;
    from: string;
    to: string[];
    subject: string;
    text: string;
    idempotencyKey: string;
    threadId?: string;
    inReplyTo?: string;
    attachments?: { filename: string; contentType: string; base64: string }[];
  },
): Promise<{ providerDraftId: string; documents?: { filename: string; contentType: string }[] }> {
  const response = await fetchImpl(`/api/mailboxes/${input.mailboxId}/drafts`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json", "idempotency-key": input.idempotencyKey },
    body: JSON.stringify({
      from: input.from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      threadId: input.threadId,
      inReplyTo: input.inReplyTo,
      attachments: input.attachments ?? [],
    }),
  });
  if (!response.ok) throw new Error("draft save failed");
  return (await response.json()) as { providerDraftId: string; documents?: { filename: string; contentType: string }[] };
}

export async function trashMessage(fetchImpl: FetchLike, mailboxId: string, messageId: string, undo = false): Promise<void> {
  const action = undo ? "undo-trash" : "trash";
  const response = await fetchImpl(`/api/mailboxes/${mailboxId}/messages/${messageId}/${action}`, {
    method: "POST",
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("trash request failed");
}

export async function disconnectMailbox(fetchImpl: FetchLike, mailboxId: string): Promise<void> {
  const response = await fetchImpl(`/api/mailboxes/${mailboxId}/disconnect`, { method: "POST", credentials: "same-origin" });
  if (!response.ok) throw new Error("disconnect failed");
}
