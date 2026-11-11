export type MailboxAccount = {
  id: string;
  workspaceId: string;
  provider: "gmail" | "outlook" | "hostinger" | "yahoo" | "icloud" | "zoho" | "aol" | "imap";
  emailAddress: string;
  connectionState: string;
  refreshTokenCiphertext: string | null;
  scopes: string;
  historyCursor: string | null;
  deltaLink: string | null;
};

export type MessageMeta = {
  id: string;
  workspaceId: string;
  mailboxId: string;
  providerMessageId: string;
  providerThreadId: string;
  fromAddress: string;
  toAddresses: string;
  subject: string;
  internalDate: string;
  labelIds: string[];
  size: number;
  hasAttachments: boolean;
};

export type DocumentRow = {
  id: string;
  workspaceId: string;
  mailboxId: string | null;
  kind: "pdf" | "docx" | "xlsx";
  title: string;
  contentCiphertext: string;
  createdAt: string;
};

export type DraftMeta = {
  id: string;
  workspaceId: string;
  mailboxId: string;
  providerDraftId: string;
  subject: string;
  toAddresses: string;
  idempotencyKey: string;
};

export type ReminderRow = {
  id: string;
  workspaceId: string;
  mailboxId: string;
  providerMessageId: string;
  note: string;
  status: "pending" | "scheduled" | "completed" | "cancelled";
  channel: "in_app";
  scheduledFor: string | null;
};

export type OauthTx = {
  state: string;
  workspaceId: string;
  provider: "gmail" | "outlook";
  codeVerifierCiphertext: string;
  createdAt: string;
  usedAt: string | null;
};

export type WorkspaceStore = {
  ensureWorkspace(id: string): Promise<{ id: string; cap: number }>;
  listMailboxes(workspaceId: string): Promise<MailboxAccount[]>;
  getMailbox(id: string): Promise<MailboxAccount | null>;
  findMailboxByEmail(provider: "gmail" | "outlook", emailAddress: string): Promise<MailboxAccount | null>;
  insertMailbox(row: MailboxAccount): Promise<void>;
  updateMailbox(row: MailboxAccount): Promise<void>;
  listMessages(workspaceId: string, mailboxId: string): Promise<MessageMeta[]>;
  getMessage(workspaceId: string, mailboxId: string, providerMessageId: string): Promise<MessageMeta | null>;
  upsertMessage(row: MessageMeta): Promise<void>;
  findDraft(workspaceId: string, idempotencyKey: string): Promise<DraftMeta | null>;
  insertDraft(row: DraftMeta): Promise<void>;
  listDrafts(workspaceId: string, mailboxId: string): Promise<DraftMeta[]>;
  listDocuments(workspaceId: string): Promise<DocumentRow[]>;
  getDocument(workspaceId: string, id: string): Promise<DocumentRow | null>;
  insertDocument(row: DocumentRow): Promise<void>;
  updateDocument(row: DocumentRow): Promise<void>;
  listDriveFiles(workspaceId: string): Promise<{ id: string; name: string; mimeType: string; webViewLink: string | null }[]>;
  insertDriveFile(row: { id: string; workspaceId: string; name: string; mimeType: string; webViewLink: string | null; createdAt: string }): Promise<void>;
  upsertUser(row: { id: string; workspaceId: string; username: string; accountEmail: string; passwordHash: string | null; createdAt: string }): Promise<void>;
  findUserByUsername(username: string): Promise<{ id: string; workspaceId: string; username: string; accountEmail: string; passwordHash: string | null } | null>;
  listUsers(workspaceId: string): Promise<{ id: string; accountEmail: string }[]>;
  putChallenge(row: { id: string; username: string; challenge: string; kind: string; expiresAt: string }): Promise<void>;
  takeChallenge(username: string, kind: string): Promise<{ challenge: string } | null>;
  putCredential(row: { credentialId: string; userId: string; publicKey: string; createdAt: string }): Promise<void>;
  listCredentials(userId: string): Promise<{ credentialId: string }[]>;
  putCredentialHealth(row: { mailboxId: string; workspaceId: string; expiresAt: string | null; status: string; notifiedFor: string | null }): Promise<void>;
  listCredentialHealth(workspaceId: string): Promise<{ mailboxId: string; expiresAt: string | null; status: string; notifiedFor: string | null }[]>;
  enqueueNotice(row: { id: string; workspaceId: string; channel: string; destination: string; subject: string; body: string; createdAt: string }): Promise<void>;
  addWaitlist(email: string, createdAt: string): Promise<void>;
  listNotices(workspaceId: string): Promise<{ id: string; channel: string; destination: string; subject: string; body: string; createdAt: string }[]>;
  listReminders(workspaceId: string): Promise<ReminderRow[]>;
  getReminder(workspaceId: string, id: string): Promise<ReminderRow | null>;
  insertReminder(row: ReminderRow): Promise<void>;
  updateReminder(row: ReminderRow): Promise<void>;
  getConsent(workspaceId: string): Promise<boolean>;
  setConsent(workspaceId: string, acceptedAt: string): Promise<void>;
  putOauth(tx: OauthTx): Promise<void>;
  getOauth(state: string): Promise<OauthTx | null>;
  markOauthUsed(state: string, usedAt: string): Promise<void>;
  recordJunk(row: {
    id: string;
    workspaceId: string;
    mailboxId: string;
    providerMessageId: string;
    action: "move_to_trash" | "undo_trash";
    previousLabelIds: string[];
    createdAt: string;
  }): Promise<void>;
  latestTrash(
    workspaceId: string,
    mailboxId: string,
    providerMessageId: string,
  ): Promise<{ previousLabelIds: string[] } | null>;
  putIfAbsent(id: string): Promise<boolean>;
};

export function createMemoryStore(): WorkspaceStore {
  const workspaces = new Map<string, { id: string; cap: number }>();
  const mailboxes = new Map<string, MailboxAccount>();
  const messages = new Map<string, MessageMeta>();
  const drafts: DraftMeta[] = [];
  const documents: DocumentRow[] = [];
  const users = new Map<string, { id: string; workspaceId: string; username: string; accountEmail: string; passwordHash: string | null; createdAt: string }>();
  const challenges: { id: string; username: string; challenge: string; kind: string; expiresAt: string }[] = [];
  const credentials: { credentialId: string; userId: string; publicKey: string; createdAt: string }[] = [];
  const health: { mailboxId: string; workspaceId: string; expiresAt: string | null; status: string; notifiedFor: string | null }[] = [];
  const notices: { id: string; workspaceId: string; channel: string; destination: string; subject: string; body: string; createdAt: string }[] = [];
  const reminders = new Map<string, ReminderRow>();
  const consent = new Set<string>();
  const oauth = new Map<string, OauthTx>();
  const junk: {
    workspaceId: string;
    mailboxId: string;
    providerMessageId: string;
    action: "move_to_trash" | "undo_trash";
    previousLabelIds: string[];
    createdAt: string;
  }[] = [];
  const notifications = new Set<string>();
  const waitlist: { email: string; createdAt: string }[] = [];
  const driveFiles: { id: string; workspaceId: string; name: string; mimeType: string; webViewLink: string | null; createdAt: string }[] = [];

  return {
    async ensureWorkspace(id) {
      const existing = workspaces.get(id);
      if (existing) return existing;
      const created = { id, cap: 1 };
      workspaces.set(id, created);
      return created;
    },
    async listMailboxes(workspaceId) {
      return [...mailboxes.values()].filter((row) => row.workspaceId === workspaceId);
    },
    async getMailbox(id) {
      return mailboxes.get(id) ?? null;
    },
    async findMailboxByEmail(provider, emailAddress) {
      return (
        [...mailboxes.values()].find(
          (row) => row.provider === provider && row.emailAddress === emailAddress && row.connectionState === "connected",
        ) ?? null
      );
    },
    async insertMailbox(row) {
      mailboxes.set(row.id, row);
    },
    async updateMailbox(row) {
      mailboxes.set(row.id, row);
    },
    async listMessages(workspaceId, mailboxId) {
      return [...messages.values()].filter((row) => row.workspaceId === workspaceId && row.mailboxId === mailboxId);
    },
    async getMessage(workspaceId, mailboxId, providerMessageId) {
      return (
        [...messages.values()].find(
          (row) =>
            row.workspaceId === workspaceId && row.mailboxId === mailboxId && row.providerMessageId === providerMessageId,
        ) ?? null
      );
    },
    async upsertMessage(row) {
      messages.set(`${row.mailboxId}:${row.providerMessageId}`, row);
    },
    async findDraft(workspaceId, idempotencyKey) {
      return drafts.find((row) => row.workspaceId === workspaceId && row.idempotencyKey === idempotencyKey) ?? null;
    },
    async insertDraft(row) {
      drafts.push(row);
    },
    async listDrafts(workspaceId, mailboxId) {
      return drafts.filter((row) => row.workspaceId === workspaceId && row.mailboxId === mailboxId);
    },
    async listDocuments(workspaceId) {
      return documents.filter((row) => row.workspaceId === workspaceId);
    },
    async insertDocument(row) {
      documents.push(row);
    },
    async getDocument(workspaceId, id) {
      return documents.find((row) => row.workspaceId === workspaceId && row.id === id) ?? null;
    },
    async updateDocument(row) {
      const index = documents.findIndex((item) => item.id === row.id && item.workspaceId === row.workspaceId);
      if (index >= 0) documents[index] = row;
    },
    async listDriveFiles(workspaceId) {
      return driveFiles.filter((row) => row.workspaceId === workspaceId).map((row) => ({ id: row.id, name: row.name, mimeType: row.mimeType, webViewLink: row.webViewLink }));
    },
    async insertDriveFile(row) {
      driveFiles.push(row);
    },
    async upsertUser(row) {
      users.set(row.username, row);
    },
    async findUserByUsername(username) {
      return users.get(username) ?? null;
    },
    async listUsers(workspaceId) {
      return [...users.values()].filter((row) => row.workspaceId === workspaceId).map((row) => ({ id: row.id, accountEmail: row.accountEmail }));
    },
    async putChallenge(row) {
      challenges.push(row);
    },
    async takeChallenge(username, kind) {
      const index = challenges.findIndex((row) => row.username === username && row.kind === kind);
      if (index < 0) return null;
      const [row] = challenges.splice(index, 1);
      return row ? { challenge: row.challenge } : null;
    },
    async putCredential(row) {
      credentials.push(row);
    },
    async listCredentials(userId) {
      return credentials.filter((row) => row.userId === userId).map((row) => ({ credentialId: row.credentialId }));
    },
    async putCredentialHealth(row) {
      const index = health.findIndex((item) => item.mailboxId === row.mailboxId);
      if (index >= 0) health[index] = row;
      else health.push(row);
    },
    async listCredentialHealth(workspaceId) {
      return health.filter((row) => row.workspaceId === workspaceId);
    },
    async addWaitlist(email, createdAt) {
      if (!waitlist.some((row) => row.email === email)) waitlist.push({ email, createdAt });
    },
    async enqueueNotice(row) {
      notices.push(row);
    },
    async listNotices(workspaceId) {
      return notices.filter((row) => row.workspaceId === workspaceId);
    },
    async listReminders(workspaceId) {
      return [...reminders.values()].filter((row) => row.workspaceId === workspaceId);
    },
    async getReminder(workspaceId, id) {
      const row = reminders.get(id);
      if (!row || row.workspaceId !== workspaceId) return null;
      return row;
    },
    async insertReminder(row) {
      reminders.set(row.id, row);
    },
    async updateReminder(row) {
      reminders.set(row.id, row);
    },
    async getConsent(workspaceId) {
      return consent.has(workspaceId);
    },
    async setConsent(workspaceId) {
      consent.add(workspaceId);
    },
    async putOauth(tx) {
      oauth.set(tx.state, tx);
    },
    async getOauth(state) {
      return oauth.get(state) ?? null;
    },
    async markOauthUsed(state, usedAt) {
      const tx = oauth.get(state);
      if (tx) oauth.set(state, { ...tx, usedAt });
    },
    async recordJunk(row) {
      junk.push(row);
    },
    async latestTrash(workspaceId, mailboxId, providerMessageId) {
      const matches = junk.filter(
        (row) =>
          row.workspaceId === workspaceId &&
          row.mailboxId === mailboxId &&
          row.providerMessageId === providerMessageId &&
          row.action === "move_to_trash",
      );
      const last = matches.at(-1);
      return last ? { previousLabelIds: last.previousLabelIds } : null;
    },
    async putIfAbsent(id) {
      if (notifications.has(id)) return false;
      notifications.add(id);
      return true;
    },
  };
}
