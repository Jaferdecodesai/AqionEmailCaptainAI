import {
  assertDocQuota,
  buildOfficeFile,
  imapPreset,
  categoryFromLabels,
  DRAFT_UNDO_SUPPORTED,
  isProtectedMessage,
  providerDraftsFolderUrl,
  reminderView,
  ADMIN_CONSENT_COPY,
  GMAIL_IDENTITY_SCOPES,
  GMAIL_MAIL_SCOPE,
  buildImapAppend,
  OAUTH_UNCONFIGURED_COPY,
  OUTLOOK_SCOPES,
  SIGN_IN_UNCONFIGURED_COPY,
  assertCanConnect,
  classifyOutlookOAuthError,
  confirmLabel,
  createOAuthState,
  createPkcePair,
  createReminder,
  oauthTransactionExpired,
  cancelReminderManually,
  scheduleReminder,
  attachmentContentType,
  attachmentFilename,
  smtpProbeCommands,
  assertSmtpProbe,
  type IngestJob,
} from "@emailcapain/domain";
import type { Context, Hono } from "hono";
import { saveProviderDraft } from "../drafts/saveDraft";
import { createTlsImapSession, type ImapSession } from "../providers/imapWire";
import { moveToTrash, undoTrash } from "../junk/trash";
import { decryptRefreshToken, encryptRefreshToken } from "../crypto/tokens";
import { buildGmailAuthUrl, gmailCreateDraft, gmailListMetadata, gmailReadMetadata, gmailTrash, gmailUndoTrash } from "../providers/gmail";
import type { FetchLike } from "../providers/guard";
import {
  buildOutlookAuthUrl,
  outlookCreateNewDraft,
  outlookUpdateDraft,
  outlookListMetadata,
  outlookTrash,
  outlookUndoTrash,
  timingSafeEqual,
} from "../providers/outlook";
import { acceptNotification } from "../sync/dedupe";
import type { AppEnv } from "./env";
import { reconcileProviderReplies } from "../reminders/reconcile";
import { registerInboxRoutes } from "./inboxRoutes";
import type { MailboxAccount, MessageMeta, WorkspaceStore } from "./store";

const SUGGESTION = "EC_SUGGESTION";
const APPLIED = "EC_APPLIED";
const RATE_LIMIT = 30;

export type ExchangeCode = (input: {
  provider: "gmail" | "outlook";
  code: string;
  codeVerifier: string;
  redirectUri: string;
  fetchImpl: FetchLike;
}) => Promise<{ refreshToken: string; emailAddress: string; accessToken: string } | { error: string; errorDescription: string }>;

export type ExchangeRefresh = (input: {
  provider: "gmail" | "outlook";
  refreshToken: string;
  fetchImpl: FetchLike;
}) => Promise<{ accessToken: string }>;

export type RouteContext = {
  env: AppEnv;
  sessionWorkspaceId?: string;
  mailboxes?: { id: string; workspaceId: string }[];
  store: WorkspaceStore;
  fetchImpl: FetchLike;
  tokenKey?: Uint8Array;
  now: () => string;
  exchangeCode?: ExchangeCode;
  exchangeRefresh?: ExchangeRefresh;
  verifyGmailHook?: (request: Request) => Promise<boolean> | boolean;
  verifyOutlookHook?: (request: Request) => Promise<boolean> | boolean;
  ingest?: { send(job: IngestJob): Promise<void> };
  rateHits?: Map<string, number[]>;
  imapSession?: ImapSession;
};

type RouteApp = Hono;

function marker(label: string): boolean {
  return label === SUGGESTION || label === APPLIED;
}

function providerLabels(labels: string[]): string[] {
  return labels.filter((label) => !label.startsWith("EC_") && !marker(label));
}

function labelState(labels: string[]): "suggestion" | "applied" | null {
  if (labels.includes(APPLIED)) return "applied";
  if (labels.includes(SUGGESTION)) return "suggestion";
  return null;
}

const DOCUMENT_TYPES = new Set([
  "text/plain",
  "text/csv",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
]);

function decodeDocuments(rows: { filename: string; contentType: string; base64: string }[]): { filename: string; contentType: string; bytes: Uint8Array }[] {
  if (rows.length > 5) throw new Error("invalid_document");
  return rows.map((row) => {
    const filename = attachmentFilename(row.filename ?? "");
    const contentType = attachmentContentType(row.contentType ?? "");
    if (!DOCUMENT_TYPES.has(contentType) || !row.base64 || !/^[A-Za-z0-9+/=\s]+$/.test(row.base64)) {
      throw new Error("invalid_document");
    }
    let bytes: Uint8Array;
    try {
      bytes = Uint8Array.from(atob(row.base64.replace(/\s/g, "")), (char) => char.charCodeAt(0));
    } catch {
      throw new Error("invalid_document");
    }
    if (bytes.byteLength === 0 || bytes.byteLength > 1_500_000) throw new Error("invalid_document");
    return { filename, contentType, bytes };
  });
}

function publicMessage(row: MessageMeta) {
  return {
    id: row.id,
    providerMessageId: row.providerMessageId,
    subject: row.subject,
    from: row.fromAddress,
    to: row.toAddresses,
    threadId: row.providerThreadId,
    internalDate: row.internalDate,
    labelState: labelState(row.labelIds),
    hasAttachments: row.hasAttachments,
    ...categoryFromLabels(row.labelIds),
    protected: isProtectedMessage(row.labelIds),
  };
}

function publicMailbox(row: MailboxAccount) {
  return {
    id: row.id,
    provider: row.provider,
    emailAddress: row.emailAddress,
    connectionState: row.connectionState,
  };
}

export function registerWorkspaceRoutes(app: RouteApp, ctx: RouteContext): void {
  const hits = ctx.rateHits ?? new Map<string, number[]>();

  function workspaceId(c: Context): string | null {
    if (ctx.env.AUTH_MODE !== "dev" || ctx.env.ENVIRONMENT === "production") return null;
    if (ctx.sessionWorkspaceId) return ctx.sessionWorkspaceId;
    const cookie = c.req.header("cookie") ?? "";
    const match = cookie.match(/(?:^|; )ec_session=([^;]+)/);
    return match?.[1] ? decodeURIComponent(match[1]) : "dev-workspace";
  }

  function denied(c: Context): Response | null {
    if (workspaceId(c)) return null;
    return c.json({ error: SIGN_IN_UNCONFIGURED_COPY }, 409);
  }

  function limited(workspace: string, action: string): boolean {
    const now = Date.parse(ctx.now());
    const key = `${workspace}:${action}`;
    const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < 60_000);
    if (recent.length >= RATE_LIMIT) {
      hits.set(key, recent);
      return true;
    }
    recent.push(now);
    hits.set(key, recent);
    return false;
  }

  async function mailboxFor(workspace: string, id: string): Promise<MailboxAccount | null> {
    if (ctx.mailboxes) {
      const injected = ctx.mailboxes.find((row) => row.id === id);
      if (!injected || injected.workspaceId !== workspace) return null;
      const stored = await ctx.store.getMailbox(id);
      if (stored && stored.workspaceId === workspace) return stored;
      return {
        id,
        workspaceId: workspace,
        provider: "gmail",
        emailAddress: "",
        connectionState: "not_connected",
        refreshTokenCiphertext: null,
        scopes: "",
        historyCursor: null,
        deltaLink: null,
      };
    }
    const stored = await ctx.store.getMailbox(id);
    if (!stored || stored.workspaceId !== workspace) return null;
    return stored;
  }

  async function accessToken(mailbox: MailboxAccount): Promise<string | null> {
    if (!mailbox.refreshTokenCiphertext || !ctx.tokenKey || !ctx.exchangeRefresh) return null;
    if (mailbox.provider !== "gmail" && mailbox.provider !== "outlook") return null;
    const refreshToken = await decryptRefreshToken(mailbox.refreshTokenCiphertext, ctx.tokenKey);
    try {
      const exchanged = await ctx.exchangeRefresh({ provider: mailbox.provider, refreshToken, fetchImpl: ctx.fetchImpl });
      if (!exchanged.accessToken) throw new Error("auth_failed");
      return exchanged.accessToken;
    } catch (error) {
      await ctx.store.putCredentialHealth({
        mailboxId: mailbox.id,
        workspaceId: mailbox.workspaceId,
        expiresAt: null,
        status: "auth_failed",
        notifiedFor: null,
      });
      throw error;
    }
  }

  async function remember(row: Omit<MessageMeta, "id"> & { id?: string }, markers: string[]): Promise<MessageMeta> {
    const saved: MessageMeta = {
      id: row.id ?? `${row.mailboxId}:${row.providerMessageId}`,
      ...row,
      labelIds: [...providerLabels(row.labelIds), ...markers],
    };
    await ctx.store.upsertMessage(saved);
    return saved;
  }

  async function syncMailbox(mailbox: MailboxAccount): Promise<MessageMeta[]> {
    const token = await accessToken(mailbox);
    if (!token) return [];
    if (mailbox.provider === "gmail") {
      let listed = await gmailListMetadata(ctx.fetchImpl, token, mailbox.historyCursor);
      if (listed.fullSyncRequired) {
        mailbox.historyCursor = null;
        listed = await gmailListMetadata(ctx.fetchImpl, token, null);
      }
      const saved: MessageMeta[] = [];
      for (const item of listed.messages) {
        const existing = await ctx.store.getMessage(mailbox.workspaceId, mailbox.id, item.id);
        const read = await gmailReadMetadata(ctx.fetchImpl, token, item.id);
        saved.push(
          await remember(
            {
              workspaceId: mailbox.workspaceId,
              mailboxId: mailbox.id,
              providerMessageId: read.id,
              providerThreadId: read.threadId,
              fromAddress: read.from,
              toAddresses: read.to,
              subject: read.subject,
              internalDate: read.internalDate,
              labelIds: read.labelIds,
              size: read.size,
              hasAttachments: read.hasAttachments,
            },
            (existing?.labelIds ?? []).filter(marker),
          ),
        );
      }
      mailbox.historyCursor = listed.nextCursor;
      await ctx.store.updateMailbox(mailbox);
      return saved;
    }
    let listed = await outlookListMetadata(ctx.fetchImpl, token, mailbox.deltaLink);
    if (listed.fullSyncRequired) {
      mailbox.deltaLink = null;
      listed = await outlookListMetadata(ctx.fetchImpl, token, null);
    }
    const saved: MessageMeta[] = [];
    for (const item of listed.messages) {
      const existing = await ctx.store.getMessage(mailbox.workspaceId, mailbox.id, item.id);
      saved.push(
        await remember(
          {
            workspaceId: mailbox.workspaceId,
            mailboxId: mailbox.id,
            providerMessageId: item.id,
            providerThreadId: item.threadId,
            fromAddress: item.from,
            toAddresses: item.to,
            subject: item.subject,
            internalDate: item.internalDate,
            labelIds: item.labelIds,
            size: item.size,
            hasAttachments: item.hasAttachments,
          },
          (existing?.labelIds ?? []).filter(marker),
        ),
      );
    }
    mailbox.deltaLink = listed.nextCursor;
    await ctx.store.updateMailbox(mailbox);
    return saved;
  }

  app.post("/api/workspaces", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const id = crypto.randomUUID();
    await ctx.store.ensureWorkspace(id);
    c.header("set-cookie", `ec_session=${id}; HttpOnly; Path=/; SameSite=Lax`);
    return c.json({ workspaceId: id });
  });

  app.get("/api/mailboxes", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const workspace = workspaceId(c)!;
    await ctx.store.ensureWorkspace(workspace);
    const rows = await ctx.store.listMailboxes(workspace);
    return c.json({
      oauthMode: ctx.env.OAUTH_MODE === "configured" ? "configured" : "unconfigured",
      mailboxes: rows.map(publicMailbox),
    });
  });

  app.post("/api/mailboxes/gmail/start", (c) => startOAuth(c, "gmail"));
  app.post("/api/mailboxes/outlook/start", (c) => startOAuth(c, "outlook"));
  app.get("/api/mailboxes/gmail/callback", (c) => finishOAuth(c, "gmail"));
  app.get("/api/mailboxes/outlook/callback", (c) => finishOAuth(c, "outlook"));

  async function startOAuth(c: Context, provider: "gmail" | "outlook") {
    const blocked = denied(c);
    if (blocked) return blocked;
    if (ctx.env.OAUTH_MODE !== "configured") return c.json({ error: OAUTH_UNCONFIGURED_COPY }, 409);
    const clientId = provider === "gmail" ? ctx.env.GMAIL_CLIENT_ID : ctx.env.OUTLOOK_CLIENT_ID;
    if (!clientId || !ctx.env.PUBLIC_APP_ORIGIN || !ctx.tokenKey) return c.json({ error: OAUTH_UNCONFIGURED_COPY }, 409);
    const workspace = workspaceId(c)!;
    if (limited(workspace, "connect")) return c.json({ error: "Too many requests" }, 429);
    const account = await ctx.store.ensureWorkspace(workspace);
    const connected = (await ctx.store.listMailboxes(workspace)).filter((row) => row.connectionState === "connected").length;
    const cap = assertCanConnect({ cap: account.cap, connectedCount: connected });
    if (!cap.ok) return c.json({ error: cap.reason }, 409);
    const pkce = await createPkcePair();
    const state = createOAuthState();
    await ctx.store.putOauth({
      state,
      workspaceId: workspace,
      provider,
      codeVerifierCiphertext: await encryptRefreshToken(pkce.verifier, ctx.tokenKey),
      createdAt: ctx.now(),
      usedAt: null,
    });
    const redirectUri = `${ctx.env.PUBLIC_APP_ORIGIN}/api/mailboxes/${provider}/callback`;
    const authorizationUrl =
      provider === "gmail"
        ? buildGmailAuthUrl({ clientId, redirectUri, state, codeChallenge: pkce.challenge })
        : buildOutlookAuthUrl({ clientId, redirectUri, state, codeChallenge: pkce.challenge });
    return c.json({ authorizationUrl, state });
  }

  async function finishOAuth(c: Context, provider: "gmail" | "outlook") {
    const blocked = denied(c);
    if (blocked) return blocked;
    const workspace = workspaceId(c)!;
    const state = c.req.query("state") ?? "";
    const tx = await ctx.store.getOauth(state);
    const matches = timingSafeEqual(state, tx?.state ?? "0".repeat(Math.max(state.length, 1)));
    if (!tx || !matches || tx.workspaceId !== workspace || tx.provider !== provider) return c.json({ error: "Not found" }, 404);
    if (tx.usedAt || oauthTransactionExpired(tx.createdAt, ctx.now())) return c.json({ error: "OAuth transaction expired." }, 400);
    await ctx.store.markOauthUsed(state, ctx.now());
    const oauthError = c.req.query("error");
    if (oauthError) {
      const kind =
        provider === "outlook"
          ? classifyOutlookOAuthError({ error: oauthError, errorDescription: c.req.query("error_description") ?? null })
          : "reconnect_required";
      if (kind === "admin_consent_required") {
        await ctx.store.insertMailbox({
          id: crypto.randomUUID(),
          workspaceId: workspace,
          provider,
          emailAddress: "",
          connectionState: "admin_consent_required",
          refreshTokenCiphertext: null,
          scopes: OUTLOOK_SCOPES.join(" "),
          historyCursor: null,
          deltaLink: null,
        });
        return c.json({ connectionState: kind, message: ADMIN_CONSENT_COPY });
      }
      return c.json({ connectionState: kind });
    }
    const code = c.req.query("code");
    if (!code || !ctx.exchangeCode || !ctx.tokenKey || !ctx.env.PUBLIC_APP_ORIGIN) {
      return c.json({ error: OAUTH_UNCONFIGURED_COPY }, 409);
    }
    const verifier = await decryptRefreshToken(tx.codeVerifierCiphertext, ctx.tokenKey);
    const exchanged = await ctx.exchangeCode({
      provider,
      code,
      codeVerifier: verifier,
      redirectUri: `${ctx.env.PUBLIC_APP_ORIGIN}/api/mailboxes/${provider}/callback`,
      fetchImpl: ctx.fetchImpl,
    });
    if ("error" in exchanged) {
      const kind = classifyOutlookOAuthError({ error: exchanged.error, errorDescription: exchanged.errorDescription });
      return c.json({ connectionState: kind, message: kind === "admin_consent_required" ? ADMIN_CONSENT_COPY : kind });
    }
    const id = crypto.randomUUID();
    const scopes = provider === "gmail" ? [...GMAIL_IDENTITY_SCOPES, GMAIL_MAIL_SCOPE].join(" ") : OUTLOOK_SCOPES.join(" ");
    await ctx.store.insertMailbox({
      id,
      workspaceId: workspace,
      provider,
      emailAddress: exchanged.emailAddress,
      connectionState: "connected",
      refreshTokenCiphertext: await encryptRefreshToken(exchanged.refreshToken, ctx.tokenKey),
      scopes,
      historyCursor: null,
      deltaLink: null,
    });
    return c.json({ mailboxId: id, connectionState: "connected", emailAddress: exchanged.emailAddress });
  }

  app.post("/api/mailboxes/imap", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    if (!ctx.tokenKey) return c.json({ error: "Credential encryption is not configured." }, 409);
    const body = (await c.req.json().catch(() => ({}))) as {
      provider?: string;
      emailAddress?: string;
      appPassword?: string;
      host?: string;
    };
    const preset = imapPreset(body.provider ?? "");
    if (!preset || !body.emailAddress || !body.appPassword) return c.json({ error: "IMAP fields are required." }, 400);
    const host = preset.host || body.host || "";
    if (!host) return c.json({ error: "IMAP host is required." }, 400);
    assertSmtpProbe(smtpProbeCommands());
    const session = ctx.imapSession ?? createTlsImapSession();
    const loggedIn = await session.login({
      host,
      port: preset.port,
      secure: true,
      username: body.emailAddress,
      password: body.appPassword,
    });
    if (!loggedIn.ok) {
      return c.json({ connectionState: "auth_failed", error: "IMAP login failed.", passwordStored: false }, 401);
    }
    const workspace = workspaceId(c)!;
    await ctx.store.ensureWorkspace(workspace);
    const id = crypto.randomUUID();
    await ctx.store.insertMailbox({
      id,
      workspaceId: workspace,
      provider: preset.provider,
      emailAddress: body.emailAddress,
      connectionState: "connected",
      refreshTokenCiphertext: await encryptRefreshToken(body.appPassword, ctx.tokenKey),
      scopes: `imap:${host}:${preset.port}:${preset.draftsFolder}`,
      historyCursor: null,
      deltaLink: null,
    });
    const expiresAt = (body as { expiresAt?: string }).expiresAt ?? null;
    if (expiresAt) {
      await ctx.store.putCredentialHealth({ mailboxId: id, workspaceId: workspace, expiresAt, status: "active", notifiedFor: null });
    }
    return c.json({
      mailboxId: id,
      provider: preset.provider,
      connectionState: "connected",
      emailAddress: body.emailAddress,
      host,
      port: preset.port,
      tls: preset.tls,
      instructions: preset.instructions,
      passwordStored: false,
    });
  });

  app.post("/api/mailboxes/:id/disconnect", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const mailbox = await mailboxFor(workspaceId(c)!, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    mailbox.connectionState = "not_connected";
    mailbox.refreshTokenCiphertext = null;
    mailbox.historyCursor = null;
    mailbox.deltaLink = null;
    await ctx.store.updateMailbox(mailbox);
    return c.json({ connectionState: "not_connected" });
  });

  app.get("/api/mailboxes/:id/messages", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const mailbox = await mailboxFor(workspaceId(c)!, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    if (mailbox.connectionState !== "connected" || !mailbox.refreshTokenCiphertext) {
      return c.json({ messages: [], sync: "not_connected" });
    }
    if (!ctx.exchangeRefresh || !ctx.tokenKey) {
      return c.json({ messages: [], sync: "not_configured", error: OAUTH_UNCONFIGURED_COPY });
    }
    const workspace = workspaceId(c)!;
    try {
      await syncMailbox(mailbox);
      const messages = await ctx.store.listMessages(workspace, mailbox.id);
      const cancelledReminders = await reconcileProviderReplies(ctx.store, mailbox);
      return c.json({ messages: messages.map(publicMessage), sync: "ok", cancelledReminders });
    } catch {
      const messages = await ctx.store.listMessages(workspace, mailbox.id);
      return c.json({ messages: messages.map(publicMessage), sync: "provider_failed", error: "Provider request failed." });
    }
  });

  app.post("/api/mailboxes/:id/messages/:messageId/label-suggestion", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const workspace = workspaceId(c)!;
    const mailbox = await mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const message = await ctx.store.getMessage(workspace, mailbox.id, c.req.param("messageId"));
    if (!message) return c.json({ error: "Not found" }, 404);
    message.labelIds = [...providerLabels(message.labelIds), SUGGESTION];
    await ctx.store.upsertMessage(message);
    return c.json({ labelState: "suggestion" });
  });

  app.post("/api/mailboxes/:id/messages/:messageId/apply-label", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const workspace = workspaceId(c)!;
    const mailbox = await mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const message = await ctx.store.getMessage(workspace, mailbox.id, c.req.param("messageId"));
    if (!message || labelState(message.labelIds) !== "suggestion") return c.json({ error: "Label is not a suggestion." }, 409);
    confirmLabel("suggestion");
    message.labelIds = [...providerLabels(message.labelIds), APPLIED];
    await ctx.store.upsertMessage(message);
    return c.json({ labelState: "applied" });
  });

  app.post("/api/mailboxes/:id/messages/:messageId/trash", (c) => trash(c, false));
  app.post("/api/mailboxes/:id/messages/:messageId/undo-trash", (c) => trash(c, true));

  async function trash(c: Context, undo: boolean) {
    const blocked = denied(c);
    if (blocked) return blocked;
    const workspace = workspaceId(c)!;
    const mailbox = await mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const providerMessageId = c.req.param("messageId");
    try {
      const token = await accessToken(mailbox);
      if (!token) return c.json({ error: OAUTH_UNCONFIGURED_COPY }, 409);
      if (!undo) {
        const message = await ctx.store.getMessage(workspace, mailbox.id, providerMessageId);
        if (message && isProtectedMessage(message.labelIds)) return c.json({ error: "This message is protected.", verified: false }, 409);
        const previous = providerLabels(message?.labelIds ?? []);
        const result = await moveToTrash(
          {
            providerTrash: async () => {
              if (mailbox.provider === "outlook") {
                await outlookTrash(ctx.fetchImpl, token, providerMessageId);
                return { previousLabelIds: previous.length > 0 ? previous : ["inbox"] };
              }
              return gmailTrash(ctx.fetchImpl, token, providerMessageId, previous);
            },
            record: async (action) => {
              await ctx.store.recordJunk({
                id: crypto.randomUUID(),
                workspaceId: workspace,
                mailboxId: mailbox.id,
                providerMessageId,
                action: "move_to_trash",
                previousLabelIds: action.previous,
                createdAt: ctx.now(),
              });
            },
          },
          { workspaceId: workspace, mailboxId: mailbox.id, providerMessageId },
        );
        return c.json({ ...result, verified: true, undoSupported: true });
      }
      const previous = await ctx.store.latestTrash(workspace, mailbox.id, providerMessageId);
      if (!previous) return c.json({ error: "Nothing to undo." }, 409);
      await undoTrash(
        {
          providerUndo: async (labels) => {
            if (mailbox.provider === "outlook") {
              await outlookUndoTrash(ctx.fetchImpl, token, providerMessageId, labels[0] ?? "inbox");
              return;
            }
            await gmailUndoTrash(ctx.fetchImpl, token, providerMessageId, labels);
          },
          record: async (action) => {
            await ctx.store.recordJunk({
              id: crypto.randomUUID(),
              workspaceId: workspace,
              mailboxId: mailbox.id,
              providerMessageId,
              action: "undo_trash",
              previousLabelIds: action.previous,
              createdAt: ctx.now(),
            });
          },
        },
        { workspaceId: workspace, mailboxId: mailbox.id, providerMessageId, previousLabelIds: previous.previousLabelIds },
      );
      return c.json({ action: "undo_trash", verified: true, undoSupported: true });
    } catch {
      return c.json({ error: "Provider request failed." }, 502);
    }
  }

  app.post("/api/mailboxes/:id/drafts", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const workspace = workspaceId(c)!;
    const mailbox = await mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    if (!(await ctx.store.getConsent(workspace))) return c.json({ error: "body processing consent is required" }, 409);
    const idempotencyKey = c.req.header("idempotency-key");
    if (!idempotencyKey) return c.json({ error: "Idempotency-Key is required." }, 400);
    const existing = await ctx.store.findDraft(workspace, idempotencyKey);
    if (existing) return c.json({ providerDraftId: existing.providerDraftId, location: "provider" });
    if (limited(workspace, "draft")) return c.json({ error: "Too many requests" }, 429);
    const body = (await c.req.json().catch(() => ({}))) as {
      from?: string;
      to?: string[];
      subject?: string;
      text?: string;
      replyTo?: string[];
      inReplyTo?: string;
      references?: string[];
      threadId?: string;
      attachments?: { filename: string; contentType: string; base64: string }[];
    };
    if (!body.from || !body.to?.length || body.to.some((address) => !address.trim()) || !body.subject || !body.text) {
      return c.json({ error: "Draft fields are required." }, 400);
    }
    const imapProviders = new Set(["yahoo", "icloud", "zoho", "aol", "hostinger", "imap"]);
    if (imapProviders.has(mailbox.provider)) {
      if (!ctx.tokenKey || !mailbox.refreshTokenCiphertext) return c.json({ error: "Credential encryption is not configured." }, 409);
      try {
        const password = await decryptRefreshToken(mailbox.refreshTokenCiphertext, ctx.tokenKey);
        const parsed = /^imap:([^:]+):(\d+):(.+)$/.exec(mailbox.scopes);
        if (!parsed?.[1] || !parsed[2] || !parsed[3]) return c.json({ error: "IMAP host is required." }, 400);
        const attachments = decodeDocuments(body.attachments ?? []);
        const { buildGmailDraftRaw } = await import("@emailcapain/domain");
        const raw = buildGmailDraftRaw({
          from: body.from,
          to: body.to,
          subject: body.subject,
          text: body.text,
          attachments,
        }).raw;
        const planned = buildImapAppend({ folder: parsed[3], raw });
        const session = ctx.imapSession ?? createTlsImapSession();
        const appended = await session.append({
          host: parsed[1],
          port: Number(parsed[2]),
          secure: true,
          username: mailbox.emailAddress,
          password,
          folder: parsed[3],
          raw,
        });
        if (!appended.ok || appended.command !== planned.command || /MAIL FROM|RCPT TO|\bDATA\b/i.test(appended.command)) {
          if (!appended.ok && appended.error === "auth_failed") {
            await ctx.store.putCredentialHealth({
              mailboxId: mailbox.id,
              workspaceId: workspace,
              expiresAt: null,
              status: "auth_failed",
              notifiedFor: null,
            });
          }
          return c.json({ error: "Provider request failed.", passwordStored: false }, 502);
        }
        await ctx.store.insertDraft({
          id: crypto.randomUUID(),
          workspaceId: workspace,
          mailboxId: mailbox.id,
          providerDraftId: appended.uid,
          subject: body.subject,
          toAddresses: body.to.join(","),
          idempotencyKey,
        });
        return c.json({
          providerDraftId: appended.uid,
          location: "provider",
          openUrl: null,
          documents: attachments.map((attachment) => ({ filename: attachment.filename, contentType: attachment.contentType })),
          undoSupported: DRAFT_UNDO_SUPPORTED,
          command: "APPEND",
        });
      } catch (error) {
        if (error instanceof Error && error.message === "invalid_document") return c.json({ error: "Attachment is not valid." }, 400);
        return c.json({ error: "Provider request failed." }, 502);
      }
    }
    try {
      const token = await accessToken(mailbox);
      if (!token) return c.json({ error: OAUTH_UNCONFIGURED_COPY }, 409);
      const attachments = decodeDocuments(body.attachments ?? []);
      const saved = await saveProviderDraft(
        {
          createRemoteDraft: async () => {
            if (mailbox.provider === "outlook") {
              if (body.inReplyTo) {
                const { outlookCreateReplyDraft, outlookAddAttachment } = await import("../providers/outlook");
                const reply = await outlookCreateReplyDraft(ctx.fetchImpl, token, body.inReplyTo);
                await outlookUpdateDraft(ctx.fetchImpl, token, reply.providerDraftId, {
                  subject: body.subject!,
                  to: body.to!,
                  text: body.text!,
                });
                for (const attachment of attachments) await outlookAddAttachment(ctx.fetchImpl, token, { draftId: reply.providerDraftId, ...attachment });
                return reply;
              }
              const created = await outlookCreateNewDraft(ctx.fetchImpl, token, { subject: body.subject!, to: body.to!, text: body.text! });
              const { outlookAddAttachment } = await import("../providers/outlook");
              for (const attachment of attachments) await outlookAddAttachment(ctx.fetchImpl, token, { draftId: created.providerDraftId, ...attachment });
              return created;
            }
            return gmailCreateDraft(ctx.fetchImpl, token, {
              from: body.from!,
              to: body.to!,
              subject: body.subject!,
              text: body.text!,
              attachments,
              replyTo: body.replyTo,
              inReplyTo: body.inReplyTo,
              references: body.references,
              threadId: body.threadId,
            });
          },
          findByKey: async (key) => {
            const row = await ctx.store.findDraft(workspace, key);
            return row ? { providerDraftId: row.providerDraftId, idempotencyKey: row.idempotencyKey } : null;
          },
          insert: async (row) => {
            await ctx.store.insertDraft({
              id: crypto.randomUUID(),
              workspaceId: workspace,
              mailboxId: mailbox.id,
              providerDraftId: String(row.providerDraftId),
              subject: String(row.subject ?? body.subject),
              toAddresses: String(row.toAddresses ?? body.to?.join(",")),
              idempotencyKey: String(row.idempotencyKey ?? idempotencyKey),
            });
          },
        },
        {
          workspaceId: workspace,
          mailboxId: mailbox.id,
          idempotencyKey,
          from: body.from,
          to: body.to,
          subject: body.subject,
          text: body.text,
          attachments,
          bodyConsentGranted: true,
        },
      );
      return c.json({
        providerDraftId: saved.providerDraftId,
        location: "provider",
        openUrl: mailbox.provider === "gmail" || mailbox.provider === "outlook" ? providerDraftsFolderUrl(mailbox.provider) : null,
        documents: attachments.map((attachment) => ({ filename: attachment.filename, contentType: attachment.contentType })),
        undoSupported: DRAFT_UNDO_SUPPORTED,
      });
    } catch (error) {
      if (error instanceof Error && error.message === "invalid_document") {
        return c.json({ error: "Attachment is not valid." }, 400);
      }
      return c.json({ error: "Provider request failed." }, 502);
    }
  });

  app.get("/api/mailboxes/:id/drafts", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const workspace = workspaceId(c)!;
    const mailbox = await mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const drafts = await ctx.store.listDrafts(workspace, mailbox.id);
    return c.json({
      drafts: drafts.map((row) => ({
        id: row.id,
        providerDraftId: row.providerDraftId,
        subject: row.subject,
        to: row.toAddresses,
        location: "provider",
      })),
    });
  });

  app.post("/api/documents", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    if (!ctx.tokenKey) return c.json({ error: "Credential encryption is not configured." }, 409);
    const workspace = workspaceId(c)!;
    const account = await ctx.store.ensureWorkspace(workspace);
    const plan = account.cap >= 3 ? "three" : account.cap === 2 ? "two" : "one";
    const body = (await c.req.json().catch(() => ({}))) as { kind?: "pdf" | "docx" | "xlsx"; title?: string; text?: string; mailboxId?: string };
    if (!body.title || body.text === undefined || (body.kind !== "pdf" && body.kind !== "docx" && body.kind !== "xlsx")) {
      return c.json({ error: "Document fields are required." }, 400);
    }
    const month = ctx.now().slice(0, 7);
    const used = (await ctx.store.listDocuments(workspace)).filter(
      (row) => row.createdAt.slice(0, 7) === month && (body.mailboxId ? row.mailboxId === body.mailboxId : true),
    ).length;
    const quota = assertDocQuota({ planIntent: plan, usedThisMonth: used });
    if (!quota.ok) return c.json({ error: quota.reason, limit: quota.limit, message: "Monthly document limit reached." }, 409);
    const file = buildOfficeFile({ kind: body.kind, title: body.title, text: body.text });
    const id = crypto.randomUUID();
    await ctx.store.insertDocument({
      id,
      workspaceId: workspace,
      mailboxId: body.mailboxId ?? null,
      kind: body.kind,
      title: body.title,
      contentCiphertext: await encryptRefreshToken(body.text, ctx.tokenKey),
      createdAt: ctx.now(),
    });
    let binary = "";
    for (const byte of file.bytes) binary += String.fromCharCode(byte);
    return c.json({
      id,
      filename: file.filename,
      contentType: file.contentType,
      base64: btoa(binary),
      storedAs: "ciphertext",
    });
  });

  app.get("/api/documents", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const workspace = workspaceId(c)!;
    const account = await ctx.store.ensureWorkspace(workspace);
    const plan = account.cap >= 3 ? "three" : account.cap === 2 ? "two" : "one";
    const rows = await ctx.store.listDocuments(workspace);
    const month = ctx.now().slice(0, 7);
    const used = rows.filter((row) => row.createdAt.slice(0, 7) === month).length;
    const quota = assertDocQuota({ planIntent: plan, usedThisMonth: used });
    return c.json({
      documents: rows.map((row) => ({ id: row.id, title: row.title, kind: row.kind, createdAt: row.createdAt })),
      used,
      limit: quota.ok ? assertDocQuota({ planIntent: plan, usedThisMonth: 0 }).ok ? (plan === "three" ? 20 : plan === "two" ? 15 : 10) : 0 : quota.limit,
    });
  });
  app.get("/api/documents/:id", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    if (!ctx.tokenKey) return c.json({ error: "Credential encryption is not configured." }, 409);
    const row = await ctx.store.getDocument(workspaceId(c)!, c.req.param("id"));
    if (!row) return c.json({ error: "Not found" }, 404);
    return c.json({ id: row.id, title: row.title, kind: row.kind, text: await decryptRefreshToken(row.contentCiphertext, ctx.tokenKey) });
  });
  app.patch("/api/documents/:id", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    if (!ctx.tokenKey) return c.json({ error: "Credential encryption is not configured." }, 409);
    const workspace = workspaceId(c)!;
    const row = await ctx.store.getDocument(workspace, c.req.param("id"));
    if (!row) return c.json({ error: "Not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { title?: string; text?: string };
    if (!body.title || body.text === undefined) return c.json({ error: "Document fields are required." }, 400);
    row.title = body.title;
    row.contentCiphertext = await encryptRefreshToken(body.text, ctx.tokenKey);
    await ctx.store.updateDocument(row);
    const file = buildOfficeFile({ kind: row.kind, title: row.title, text: body.text });
    let binary = "";
    for (const byte of file.bytes) binary += String.fromCharCode(byte);
    return c.json({ id: row.id, filename: file.filename, contentType: file.contentType, base64: btoa(binary), storedAs: "ciphertext", counted: false });
  });

  app.get("/api/reminders", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const reminders = await ctx.store.listReminders(workspaceId(c)!);
    return c.json({
      reminders: reminders.map((row) => ({
        id: row.id,
        mailboxId: row.mailboxId,
        providerMessageId: row.providerMessageId,
        note: row.note,
        status: reminderView(row, ctx.now()),
        storedStatus: row.status,
        channel: row.channel,
        scheduledFor: row.scheduledFor,
        timezone: "Asia/Dubai",
        delivered: false,
      })),
    });
  });

  app.post("/api/reminders", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const body = (await c.req.json().catch(() => ({}))) as { mailboxId?: string; providerMessageId?: string; note?: string };
    if (!body.note) return c.json({ error: "Reminder note is required." }, 400);
    const created = createReminder({
      mailboxId: body.mailboxId ?? "",
      providerMessageId: body.providerMessageId ?? "",
      note: body.note,
    });
    const row = { id: crypto.randomUUID(), workspaceId: workspaceId(c)!, ...created };
    await ctx.store.insertReminder(row);
    return c.json(row);
  });

  app.patch("/api/reminders/:id", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const workspace = workspaceId(c)!;
    const current = await ctx.store.getReminder(workspace, c.req.param("id"));
    if (!current) return c.json({ error: "Not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { scheduledFor?: string; status?: ReminderRowStatus; mode?: string; replied?: boolean };
    if (body.replied === true) return c.json({ error: "no_reply_evidence", delivered: false }, 409);
    if (body.status === "cancelled" && body.mode === "manual") {
      const cancelled = cancelReminderManually(current);
      await ctx.store.updateReminder({ ...current, status: "cancelled" });
      return c.json({ ...cancelled, delivered: false, timezone: "Asia/Dubai" });
    }
    if (body.status === "cancelled") return c.json({ error: "manual_cancel_required", delivered: false }, 409);
    if (body.scheduledFor) {
      const scheduled = scheduleReminder(current, body.scheduledFor);
      const next = { ...current, ...scheduled };
      await ctx.store.updateReminder(next);
      return c.json({ ...next, delivered: false, timezone: "Asia/Dubai" });
    }
    if (body.status === "completed") {
      const next = { ...current, status: body.status };
      await ctx.store.updateReminder(next);
      return c.json({ ...next, delivered: false });
    }
    return c.json({ ...current, delivered: false });
  });

  app.get("/api/consent", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    return c.json({ granted: await ctx.store.getConsent(workspaceId(c)!) });
  });

  app.post("/api/consent", async (c) => {
    const blocked = denied(c);
    if (blocked) return blocked;
    const body = (await c.req.json().catch(() => ({}))) as { accepted?: boolean };
    if (body.accepted !== true) return c.json({ error: "Content processing was refused." }, 409);
    await ctx.store.setConsent(workspaceId(c)!, ctx.now());
    return c.json({ granted: true });
  });

  app.post("/api/hooks/gmail", (c) => hook(c, "gmail"));
  app.post("/api/hooks/outlook", (c) => hook(c, "outlook"));

  async function hook(c: Context, provider: "gmail" | "outlook") {
    const verify = provider === "gmail" ? ctx.verifyGmailHook : ctx.verifyOutlookHook;
    if (!verify) return c.json({ error: "Webhook verification is not configured." }, 401);
    if (!(await verify(c.req.raw))) return c.json({ error: "Webhook verification failed." }, 401);
    const payload = (await c.req.json().catch(() => null)) as { message?: { messageId?: string; data?: string }; clientState?: string } | null;
    const messageId = payload?.message?.messageId;
    const data = payload?.message?.data;
    if (!messageId || !data) return c.json({ error: "Webhook payload is invalid." }, 400);
    let decoded: { emailAddress?: string; body?: unknown };
    try {
      decoded = JSON.parse(atob(data.replaceAll("-", "+").replaceAll("_", "/")));
    } catch {
      return c.json({ error: "Webhook payload is invalid." }, 400);
    }
    if (!decoded.emailAddress || "body" in decoded) return c.json({ error: "Webhook payload is invalid." }, 400);
    const mailbox = await ctx.store.findMailboxByEmail(provider, decoded.emailAddress);
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const status = await acceptNotification(ctx.store, {
      provider,
      mailboxId: mailbox.id,
      notificationId: messageId,
    });
    if (status === "duplicate") return c.json({ status: "duplicate" }, 202);
    if (ctx.ingest) await ctx.ingest.send({ provider, mailboxId: mailbox.id, notificationId: messageId });
    return c.json({ status: "accepted" }, 202);
  }

  registerInboxRoutes(app, ctx, { workspaceId, denied, mailboxFor, accessToken });
}

type ReminderRowStatus = "pending" | "scheduled" | "completed" | "cancelled";
