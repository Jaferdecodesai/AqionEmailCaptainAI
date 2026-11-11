import type { DraftMeta, MailboxAccount, MessageMeta, OauthTx, ReminderRow, WorkspaceStore } from "./store";

export type D1Like = {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
      first<T = Record<string, unknown>>(): Promise<T | null>;
      run(): Promise<unknown>;
    };
  };
};

function text(value: unknown): string {
  return value == null ? "" : String(value);
}

function nullable(value: unknown): string | null {
  return value == null || value === "" ? null : String(value);
}

function labels(value: unknown): string[] {
  if (typeof value !== "string" || value.length === 0) return [];
  return JSON.parse(value) as string[];
}

function mailbox(row: Record<string, unknown>): MailboxAccount {
  return {
    id: text(row.id),
    workspaceId: text(row.workspace_id),
    provider: text(row.provider) as MailboxAccount["provider"],
    emailAddress: text(row.email_address),
    connectionState: text(row.connection_state),
    refreshTokenCiphertext: nullable(row.refresh_token_ciphertext),
    scopes: text(row.scopes),
    historyCursor: nullable(row.history_cursor),
    deltaLink: nullable(row.delta_link),
  };
}

function message(row: Record<string, unknown>): MessageMeta {
  return {
    id: text(row.id),
    workspaceId: text(row.workspace_id),
    mailboxId: text(row.mailbox_id),
    providerMessageId: text(row.provider_message_id),
    providerThreadId: text(row.provider_thread_id),
    fromAddress: text(row.from_address),
    toAddresses: text(row.to_addresses),
    subject: text(row.subject),
    internalDate: text(row.internal_date),
    labelIds: labels(row.label_ids),
    size: Number(row.size ?? 0),
    hasAttachments: Number(row.has_attachments ?? 0) === 1,
  };
}

export function createD1Store(db: D1Like): WorkspaceStore {
  const one = async (sql: string, values: unknown[]) => (await db.prepare(sql).bind(...values).first<Record<string, unknown>>()) ?? null;
  const many = async (sql: string, values: unknown[]) => (await db.prepare(sql).bind(...values).all<Record<string, unknown>>()).results ?? [];
  const run = (sql: string, values: unknown[]) => db.prepare(sql).bind(...values).run();

  return {
    async ensureWorkspace(id) {
      await run(
        `INSERT INTO workspaces (id, owner_user_id, plan_intent, mailbox_cap, billing_status, billing_period)
         VALUES (?1, ?1, 'one', 1, 'charging_disabled', 'unconfirmed')
         ON CONFLICT(id) DO NOTHING`,
        [id],
      );
      const row = await one("SELECT mailbox_cap FROM workspaces WHERE id = ?1", [id]);
      return { id, cap: Number(row?.mailbox_cap ?? 1) };
    },
    async listMailboxes(workspaceId) {
      const rows = await many("SELECT * FROM mailbox_accounts WHERE workspace_id = ?1", [workspaceId]);
      return rows.map(mailbox);
    },
    async getMailbox(id) {
      const row = await one("SELECT * FROM mailbox_accounts WHERE id = ?1", [id]);
      return row ? mailbox(row) : null;
    },
    async findMailboxByEmail(provider, emailAddress) {
      const row = await one(
        `SELECT * FROM mailbox_accounts
         WHERE provider = ?1 AND email_address = ?2 AND connection_state = 'connected' LIMIT 1`,
        [provider, emailAddress],
      );
      return row ? mailbox(row) : null;
    },
    async insertMailbox(row) {
      await run(
        `INSERT INTO mailbox_accounts
         (id, workspace_id, provider, email_address, connection_state, refresh_token_ciphertext, scopes, history_cursor, delta_link)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
        [
          row.id,
          row.workspaceId,
          row.provider,
          row.emailAddress,
          row.connectionState,
          row.refreshTokenCiphertext,
          row.scopes,
          row.historyCursor,
          row.deltaLink,
        ],
      );
    },
    async updateMailbox(row) {
      await run(
        `UPDATE mailbox_accounts
         SET email_address = ?1, connection_state = ?2, refresh_token_ciphertext = ?3, scopes = ?4, history_cursor = ?5, delta_link = ?6
         WHERE id = ?7 AND workspace_id = ?8`,
        [
          row.emailAddress,
          row.connectionState,
          row.refreshTokenCiphertext,
          row.scopes,
          row.historyCursor,
          row.deltaLink,
          row.id,
          row.workspaceId,
        ],
      );
    },
    async listMessages(workspaceId, mailboxId) {
      const rows = await many(
        "SELECT * FROM message_metadata WHERE workspace_id = ?1 AND mailbox_id = ?2",
        [workspaceId, mailboxId],
      );
      return rows.map(message);
    },
    async getMessage(workspaceId, mailboxId, providerMessageId) {
      const row = await one(
        `SELECT * FROM message_metadata
         WHERE workspace_id = ?1 AND mailbox_id = ?2 AND provider_message_id = ?3`,
        [workspaceId, mailboxId, providerMessageId],
      );
      return row ? message(row) : null;
    },
    async upsertMessage(row) {
      await run(
        `INSERT INTO message_metadata
         (id, workspace_id, mailbox_id, provider_message_id, provider_thread_id, from_address, to_addresses, subject, internal_date, label_ids, size, has_attachments)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
         ON CONFLICT(id) DO UPDATE SET
           from_address = excluded.from_address,
           to_addresses = excluded.to_addresses,
           subject = excluded.subject,
           internal_date = excluded.internal_date,
           label_ids = excluded.label_ids,
           size = excluded.size,
           has_attachments = excluded.has_attachments`,
        [
          row.id,
          row.workspaceId,
          row.mailboxId,
          row.providerMessageId,
          row.providerThreadId,
          row.fromAddress,
          row.toAddresses,
          row.subject,
          row.internalDate,
          JSON.stringify(row.labelIds),
          row.size,
          row.hasAttachments ? 1 : 0,
        ],
      );
    },
    async findDraft(workspaceId, idempotencyKey) {
      const row = await one(
        "SELECT * FROM provider_drafts WHERE workspace_id = ?1 AND idempotency_key = ?2",
        [workspaceId, idempotencyKey],
      );
      if (!row) return null;
      return draft(row);
    },
    async insertDraft(row) {
      await run(
        `INSERT INTO provider_drafts
         (id, workspace_id, mailbox_id, location, provider_draft_id, subject, to_addresses, idempotency_key)
         VALUES (?1, ?2, ?3, 'provider', ?4, ?5, ?6, ?7)`,
        [row.id, row.workspaceId, row.mailboxId, row.providerDraftId, row.subject, row.toAddresses, row.idempotencyKey],
      );
    },
    async listDocuments(workspaceId) {
      const rows = await many("SELECT * FROM workspace_documents WHERE workspace_id = ?1", [workspaceId]);
      return rows.map((row) => ({
        id: String(row.id),
        workspaceId: String(row.workspace_id),
        mailboxId: row.mailbox_id ? String(row.mailbox_id) : null,
        kind: String(row.kind) as "pdf" | "docx" | "xlsx",
        title: String(row.title),
        contentCiphertext: String(row.content_ciphertext),
        createdAt: String(row.created_at),
      }));
    },
    async upsertUser(row) {
      await run(
        `INSERT INTO account_users (id, workspace_id, username, account_email, password_hash, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(username) DO UPDATE SET account_email = excluded.account_email, password_hash = excluded.password_hash`,
        [row.id, row.workspaceId, row.username, row.accountEmail, row.passwordHash, row.createdAt],
      );
    },
    async listUsers(workspaceId) {
      const rows = await many("SELECT id, account_email FROM account_users WHERE workspace_id = ?1", [workspaceId]);
      return rows.map((row) => ({ id: String(row.id), accountEmail: String(row.account_email) }));
    },
    async findUserByUsername(username) {
      const row = await one("SELECT * FROM account_users WHERE username = ?1", [username]);
      if (!row) return null;
      return {
        id: String(row.id),
        workspaceId: String(row.workspace_id),
        username: String(row.username),
        accountEmail: String(row.account_email),
        passwordHash: row.password_hash ? String(row.password_hash) : null,
      };
    },
    async putChallenge(row) {
      await run(
        `INSERT INTO webauthn_challenges (id, username, challenge, kind, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)`,
        [row.id, row.username, row.challenge, row.kind, row.expiresAt],
      );
    },
    async takeChallenge(username, kind) {
      const row = await one(
        "SELECT * FROM webauthn_challenges WHERE username = ?1 AND kind = ?2 ORDER BY expires_at DESC LIMIT 1",
        [username, kind],
      );
      if (!row) return null;
      await run("DELETE FROM webauthn_challenges WHERE id = ?1", [row.id]);
      return { challenge: String(row.challenge) };
    },
    async listCredentials(userId) {
      const rows = await many("SELECT credential_id FROM webauthn_credentials WHERE user_id = ?1", [userId]);
      return rows.map((row) => ({ credentialId: String(row.credential_id) }));
    },
    async putCredential(row) {
      await run(
        `INSERT INTO webauthn_credentials (credential_id, user_id, public_key, counter, created_at) VALUES (?1, ?2, ?3, 0, ?4)`,
        [row.credentialId, row.userId, row.publicKey, row.createdAt],
      );
    },
    async putCredentialHealth(row) {
      await run(
        `INSERT INTO credential_health (mailbox_id, workspace_id, expires_at, status, notified_for)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(mailbox_id) DO UPDATE SET expires_at = excluded.expires_at, status = excluded.status, notified_for = excluded.notified_for`,
        [row.mailboxId, row.workspaceId, row.expiresAt, row.status, row.notifiedFor],
      );
    },
    async listCredentialHealth(workspaceId) {
      const rows = await many("SELECT * FROM credential_health WHERE workspace_id = ?1", [workspaceId]);
      return rows.map((row) => ({
        mailboxId: String(row.mailbox_id),
        expiresAt: row.expires_at ? String(row.expires_at) : null,
        status: String(row.status),
        notifiedFor: row.notified_for ? String(row.notified_for) : null,
      }));
    },
    async addWaitlist(email, createdAt) {
      await run(
        `INSERT INTO waitlist_signups (email, created_at) VALUES (?1, ?2)
         ON CONFLICT(email) DO NOTHING`,
        [email, createdAt],
      );
    },
    async enqueueNotice(row) {
      await run(
        `INSERT INTO notification_outbox (id, workspace_id, channel, destination, subject, body, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
        [row.id, row.workspaceId, row.channel, row.destination, row.subject, row.body, row.createdAt],
      );
    },
    async listNotices(workspaceId) {
      const rows = await many("SELECT * FROM notification_outbox WHERE workspace_id = ?1", [workspaceId]);
      return rows.map((row) => ({
        id: String(row.id),
        channel: String(row.channel),
        destination: String(row.destination),
        subject: String(row.subject),
        body: String(row.body),
        createdAt: String(row.created_at),
      }));
    },
    async getDocument(workspaceId, id) {
      const row = await one("SELECT * FROM workspace_documents WHERE workspace_id = ?1 AND id = ?2", [workspaceId, id]);
      if (!row) return null;
      return {
        id: String(row.id),
        workspaceId: String(row.workspace_id),
        mailboxId: row.mailbox_id ? String(row.mailbox_id) : null,
        kind: String(row.kind) as "pdf" | "docx" | "xlsx",
        title: String(row.title),
        contentCiphertext: String(row.content_ciphertext),
        createdAt: String(row.created_at),
      };
    },
    async updateDocument(row) {
      await run(
        `UPDATE workspace_documents SET title = ?1, content_ciphertext = ?2 WHERE id = ?3 AND workspace_id = ?4`,
        [row.title, row.contentCiphertext, row.id, row.workspaceId],
      );
    },
    async listDriveFiles(workspaceId) {
      const rows = await many("SELECT * FROM drive_files WHERE workspace_id = ?1", [workspaceId]);
      return rows.map((row) => ({
        id: String(row.id),
        name: String(row.name),
        mimeType: String(row.mime_type),
        webViewLink: row.web_view_link ? String(row.web_view_link) : null,
      }));
    },
    async insertDriveFile(row) {
      await run(
        `INSERT INTO drive_files (id, workspace_id, name, mime_type, web_view_link, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
        [row.id, row.workspaceId, row.name, row.mimeType, row.webViewLink, row.createdAt],
      );
    },
    async insertDocument(row) {
      await run(
        `INSERT INTO workspace_documents
         (id, workspace_id, mailbox_id, kind, title, content_ciphertext, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
        [row.id, row.workspaceId, row.mailboxId, row.kind, row.title, row.contentCiphertext, row.createdAt],
      );
    },
    async listDrafts(workspaceId, mailboxId) {
      const rows = await many(
        "SELECT * FROM provider_drafts WHERE workspace_id = ?1 AND mailbox_id = ?2",
        [workspaceId, mailboxId],
      );
      return rows.map(draft);
    },
    async listReminders(workspaceId) {
      const rows = await many("SELECT * FROM reminders WHERE workspace_id = ?1", [workspaceId]);
      return rows.map(reminder);
    },
    async getReminder(workspaceId, id) {
      const row = await one("SELECT * FROM reminders WHERE workspace_id = ?1 AND id = ?2", [workspaceId, id]);
      return row ? reminder(row) : null;
    },
    async insertReminder(row) {
      await run(
        `INSERT INTO reminders
         (id, workspace_id, mailbox_id, provider_message_id, note, status, channel, scheduled_for)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'in_app', ?7)`,
        [row.id, row.workspaceId, row.mailboxId, row.providerMessageId, row.note, row.status, row.scheduledFor],
      );
    },
    async updateReminder(row) {
      await run(
        `UPDATE reminders SET note = ?1, status = ?2, scheduled_for = ?3
         WHERE id = ?4 AND workspace_id = ?5`,
        [row.note, row.status, row.scheduledFor, row.id, row.workspaceId],
      );
    },
    async getConsent(workspaceId) {
      const row = await one("SELECT id FROM consent_records WHERE workspace_id = ?1 LIMIT 1", [workspaceId]);
      return Boolean(row);
    },
    async setConsent(workspaceId, acceptedAt) {
      await run(
        "INSERT INTO consent_records (id, workspace_id, version, accepted_at) VALUES (?1, ?2, 'body-processing-1', ?3)",
        [crypto.randomUUID(), workspaceId, acceptedAt],
      );
    },
    async putOauth(tx) {
      await run(
        `INSERT INTO oauth_transactions (state, workspace_id, provider, code_verifier_ciphertext, created_at, used_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
        [tx.state, tx.workspaceId, tx.provider, tx.codeVerifierCiphertext, tx.createdAt, tx.usedAt],
      );
    },
    async getOauth(state) {
      const row = await one("SELECT * FROM oauth_transactions WHERE state = ?1", [state]);
      if (!row) return null;
      return {
        state: text(row.state),
        workspaceId: text(row.workspace_id),
        provider: text(row.provider) as OauthTx["provider"],
        codeVerifierCiphertext: text(row.code_verifier_ciphertext),
        createdAt: text(row.created_at),
        usedAt: nullable(row.used_at),
      };
    },
    async markOauthUsed(state, usedAt) {
      await run("UPDATE oauth_transactions SET used_at = ?1 WHERE state = ?2", [usedAt, state]);
    },
    async recordJunk(row) {
      await run(
        `INSERT INTO junk_actions
         (id, workspace_id, mailbox_id, provider_message_id, action, previous_label_ids, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
        [row.id, row.workspaceId, row.mailboxId, row.providerMessageId, row.action, JSON.stringify(row.previousLabelIds), row.createdAt],
      );
    },
    async latestTrash(workspaceId, mailboxId, providerMessageId) {
      const row = await one(
        `SELECT previous_label_ids FROM junk_actions
         WHERE workspace_id = ?1 AND mailbox_id = ?2 AND provider_message_id = ?3 AND action = 'move_to_trash'
         ORDER BY created_at DESC LIMIT 1`,
        [workspaceId, mailboxId, providerMessageId],
      );
      return row ? { previousLabelIds: labels(row.previous_label_ids) } : null;
    },
    async putIfAbsent(id) {
      const [provider, mailboxId, ...rest] = id.split(":");
      const notificationId = rest.join(":");
      try {
        await run(
          "INSERT INTO notification_receipts (provider, mailbox_id, notification_id) VALUES (?1, ?2, ?3)",
          [provider, mailboxId, notificationId],
        );
        return true;
      } catch {
        return false;
      }
    },
  };
}

function draft(row: Record<string, unknown>): DraftMeta {
  return {
    id: text(row.id),
    workspaceId: text(row.workspace_id),
    mailboxId: text(row.mailbox_id),
    providerDraftId: text(row.provider_draft_id),
    subject: text(row.subject),
    toAddresses: text(row.to_addresses),
    idempotencyKey: text(row.idempotency_key),
  };
}

function reminder(row: Record<string, unknown>): ReminderRow {
  return {
    id: text(row.id),
    workspaceId: text(row.workspace_id),
    mailboxId: text(row.mailbox_id),
    providerMessageId: text(row.provider_message_id),
    note: text(row.note),
    status: text(row.status) as ReminderRow["status"],
    channel: "in_app",
    scheduledFor: nullable(row.scheduled_for),
  };
}
