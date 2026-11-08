import {
  HOSTINGER_DEFERRED_COPY,
  OAUTH_UNCONFIGURED_COPY,
  SIGN_IN_UNCONFIGURED_COPY,
} from "@emailcapain/domain";

export type MailboxSnapshot = {
  id?: string;
  provider: "gmail" | "outlook" | "hostinger";
  connectionState: string;
  emailAddress: string;
};

export type MessageSnapshot = {
  id: string;
  providerMessageId?: string;
  subject: string;
  labelState: "suggestion" | "applied" | null;
  category?: string | null;
  categoryState?: "suggestion" | "applied" | null;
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
  if (session.status === 409) return unconfiguredWorkspace();
  const sessionBody = (await session.json()) as { workspaceId?: string };
  if (!session.ok || !sessionBody.workspaceId) return unconfiguredWorkspace();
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
    mailboxes.some((mailbox) => mailbox.provider === "hostinger") ? HOSTINGER_DEFERRED_COPY : "",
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

export async function postJson(fetchImpl: FetchLike, path: string, body?: unknown, headers?: HeadersInit): Promise<Response> {
  return fetchImpl(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
