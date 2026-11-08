import type { Context, Hono } from "hono";
import {
  ARCHIVE_UNDO_SUPPORTED,
  applyInboxCategory,
  assertRuleApply,
  categoryFromLabels,
  categoryLabels,
  cleanupGroups,
  dryRunSenderRule,
  issueActionPermit,
  readActionPermit,
  selectableIds,
  isProtectedMessage,
  suggestWithCorrection,
  type InboxCategory,
  type RuleAction,
} from "@emailcapain/domain";
import { moveToTrash } from "../junk/trash";
import { gmailArchive, gmailMarkRead, gmailTrash, gmailUndoArchive } from "../providers/gmail";
import { outlookArchive, outlookMarkRead, outlookTrash, outlookUndoArchive } from "../providers/outlook";
import type { MessageMeta } from "./store";
import type { RouteContext } from "./workspaceRoutes";

type Helpers = {
  workspaceId(c: Context): string | null;
  denied(c: Context): Response | null;
  mailboxFor(workspace: string, id: string): Promise<import("./store").MailboxAccount | null>;
  accessToken(mailbox: import("./store").MailboxAccount): Promise<string | null>;
};

function stripCategory(labels: string[]): string[] {
  return labels.filter((label) => !label.startsWith("EC_CAT") && !label.startsWith("EC_CORRECT:") && !label.startsWith("EC_ARCH"));
}

export function registerInboxRoutes(app: Hono, ctx: RouteContext, helpers: Helpers): void {
  const toCleanup = (row: MessageMeta) => ({
    id: row.id,
    providerMessageId: row.providerMessageId,
    from: row.fromAddress,
    subject: row.subject,
    internalDate: row.internalDate,
    size: row.size,
    labelIds: row.labelIds,
  });

  app.post("/api/mailboxes/:id/messages/:messageId/category", async (c) => {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const message = await ctx.store.getMessage(workspace, mailbox.id, c.req.param("messageId"));
    if (!message) return c.json({ error: "Not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { chosen?: InboxCategory };
    const prior = (await ctx.store.listMessages(workspace, mailbox.id))
      .map((row) => {
        const corrected = row.labelIds.find((label) => label.startsWith("EC_CORRECT:"))?.slice("EC_CORRECT:".length);
        return corrected ? { from: row.fromAddress, category: corrected as InboxCategory } : null;
      })
      .filter((row): row is { from: string; category: InboxCategory } => row !== null);
    const suggestion = suggestWithCorrection({ from: message.fromAddress, subject: message.subject, labelIds: message.labelIds }, prior);
    if (!body.chosen) {
      message.labelIds = [...stripCategory(message.labelIds), ...categoryLabels(suggestion.category, "suggestion", false)];
      await ctx.store.upsertMessage(message);
      return c.json({ ...suggestion, providerVerified: false });
    }
    const applied = applyInboxCategory({ suggested: suggestion.category, chosen: body.chosen });
    message.labelIds = [...stripCategory(message.labelIds), ...categoryLabels(applied.category, "applied", applied.corrected)];
    await ctx.store.upsertMessage(message);
    return c.json({ ...applied, providerVerified: false, reason: applied.corrected ? "correction" : suggestion.reason });
  });

  app.post("/api/mailboxes/:id/messages/:messageId/archive", (c) => archive(c, false));
  app.post("/api/mailboxes/:id/messages/:messageId/undo-archive", (c) => archive(c, true));

  async function archive(c: Context, undo: boolean) {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const message = await ctx.store.getMessage(workspace, mailbox.id, c.req.param("messageId"));
    if (!message) return c.json({ error: "Not found" }, 404);
    if (!undo && isProtectedMessage(message.labelIds)) return c.json({ error: "This message is protected.", verified: false }, 409);
    const token = await helpers.accessToken(mailbox);
    if (!token || (mailbox.provider !== "gmail" && mailbox.provider !== "outlook")) {
      return c.json({ error: "Provider connection is not configured.", verified: false, undoSupported: ARCHIVE_UNDO_SUPPORTED }, 409);
    }
    try {
      if (!undo) {
        const result = mailbox.provider === "outlook" ? await outlookArchive(ctx.fetchImpl, token, message.providerMessageId) : await gmailArchive(ctx.fetchImpl, token, message.providerMessageId);
        const previous = message.labelIds.find((label) => label === "INBOX" || label === "inbox") ?? "INBOX";
        message.labelIds = [...message.labelIds.filter((label) => !label.startsWith("EC_ARCH")), `EC_ARCHIVED`, `EC_ARCHPREV:${previous}`];
        await ctx.store.upsertMessage(message);
        return c.json({ action: "archive", verified: result.verified, providerStatus: result.providerStatus, undoSupported: ARCHIVE_UNDO_SUPPORTED });
      }
      const previous = message.labelIds.find((label) => label.startsWith("EC_ARCHPREV:"))?.slice("EC_ARCHPREV:".length);
      if (!previous) return c.json({ error: "Nothing to undo.", verified: false }, 409);
      const result =
        mailbox.provider === "outlook"
          ? await outlookUndoArchive(ctx.fetchImpl, token, message.providerMessageId, previous)
          : await gmailUndoArchive(ctx.fetchImpl, token, message.providerMessageId);
      message.labelIds = message.labelIds.filter((label) => !label.startsWith("EC_ARCH"));
      await ctx.store.upsertMessage(message);
      return c.json({ action: "undo_archive", verified: result.verified, providerStatus: result.providerStatus, restored: previous });
    } catch {
      return c.json({ error: "Provider request failed.", verified: false }, 502);
    }
  }

  app.post("/api/mailboxes/:id/messages/:messageId/read", async (c) => {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const message = await ctx.store.getMessage(workspace, mailbox.id, c.req.param("messageId"));
    if (!message) return c.json({ error: "Not found" }, 404);
    const token = await helpers.accessToken(mailbox);
    if (!token || (mailbox.provider !== "gmail" && mailbox.provider !== "outlook")) {
      message.labelIds = [...message.labelIds.filter((label) => label !== "EC_READ"), "EC_READ"];
      await ctx.store.upsertMessage(message);
      return c.json({ action: "read", verified: false });
    }
    try {
      const result = mailbox.provider === "outlook" ? await outlookMarkRead(ctx.fetchImpl, token, message.providerMessageId) : await gmailMarkRead(ctx.fetchImpl, token, message.providerMessageId);
      message.labelIds = [...message.labelIds.filter((label) => label !== "UNREAD"), "EC_READ"];
      await ctx.store.upsertMessage(message);
      return c.json({ action: "read", verified: result.verified, providerStatus: result.providerStatus });
    } catch {
      return c.json({ error: "Provider request failed.", verified: false }, 502);
    }
  });

  function expiry(nowIso: string): string {
    return new Date(Date.parse(nowIso) + 10 * 60 * 1000).toISOString();
  }

  app.get("/api/mailboxes/:id/cleanup", async (c) => {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const requestedBy = c.req.query("by");
    const by: "sender" | "age" | "size" = requestedBy === "age" || requestedBy === "size" ? requestedBy : "sender";
    const messages = await ctx.store.listMessages(workspace, mailbox.id);
    const preview = cleanupGroups(messages.map(toCleanup), by, ctx.now());
    return c.json({ by, ...preview, autoTrash: false });
  });

  app.post("/api/mailboxes/:id/cleanup/preview", async (c) => {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    if (!ctx.tokenKey) return c.json({ error: "Confirmation signing is not configured." }, 409);
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { messageIds?: string[]; by?: "sender" | "age" | "size" };
    const by = body.by === "age" || body.by === "size" ? body.by : "sender";
    const messages = await ctx.store.listMessages(workspace, mailbox.id);
    const preview = cleanupGroups(messages.map(toCleanup), by, ctx.now());
    const selection = selectableIds(body.messageIds ?? [], preview.groups);
    if (!selection.ok) return c.json({ error: selection.error }, 409);
    const expiresAt = expiry(ctx.now());
    const token = await issueActionPermit(
      { workspaceId: workspace, mailboxId: mailbox.id, action: "trash", messageIds: selection.messageIds, expiresAt },
      ctx.tokenKey,
    );
    return c.json({ token, expiresAt, mailboxId: mailbox.id, action: "trash", messageIds: selection.messageIds, excludedIds: preview.excludedIds });
  });

  app.post("/api/mailboxes/:id/cleanup", async (c) => {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    if (!ctx.tokenKey) return c.json({ error: "Confirmation signing is not configured.", verified: false }, 409);
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { token?: string; confirmed?: boolean };
    if (!body.token) return c.json({ error: "cleanup_permit_required", verified: false }, 409);
    const permit = await readActionPermit(body.token, ctx.tokenKey, ctx.now());
    if ("error" in permit) return c.json({ error: permit.error, verified: false }, 409);
    if (permit.workspaceId !== workspace || permit.mailboxId !== mailbox.id || permit.action !== "trash") {
      return c.json({ error: "Not found" }, 404);
    }
    const messages = await ctx.store.listMessages(workspace, mailbox.id);
    const preview = cleanupGroups(messages.map(toCleanup), "sender", ctx.now());
    const age = cleanupGroups(messages.map(toCleanup), "age", ctx.now());
    const size = cleanupGroups(messages.map(toCleanup), "size", ctx.now());
    const stillAllowed = selectableIds(permit.messageIds, [...preview.groups, ...age.groups, ...size.groups]);
    if (!stillAllowed.ok || stillAllowed.messageIds.length !== permit.messageIds.length) {
      return c.json({ error: "selection_changed", verified: false }, 409);
    }
    const access = await helpers.accessToken(mailbox);
    if (!access || (mailbox.provider !== "gmail" && mailbox.provider !== "outlook")) {
      return c.json({ error: "Provider connection is not configured.", verified: false }, 409);
    }
    const results = [];
    for (const messageId of stillAllowed.messageIds) {
      try {
        const trashed = await moveToTrash(
          {
            providerTrash: async () => {
              if (mailbox.provider === "outlook") {
                await outlookTrash(ctx.fetchImpl, access, messageId);
                return { previousLabelIds: ["inbox"] };
              }
              const message = messages.find((row) => row.providerMessageId === messageId);
              return gmailTrash(ctx.fetchImpl, access, messageId, (message?.labelIds ?? []).filter((label) => !label.startsWith("EC_")));
            },
            record: async (action) => {
              await ctx.store.recordJunk({
                id: crypto.randomUUID(),
                workspaceId: workspace,
                mailboxId: mailbox.id,
                providerMessageId: messageId,
                action: "move_to_trash",
                previousLabelIds: action.previous,
                createdAt: ctx.now(),
              });
            },
          },
          { workspaceId: workspace, mailboxId: mailbox.id, providerMessageId: messageId },
        );
        results.push({ id: messageId, ...trashed, verified: true });
      } catch {
        results.push({ id: messageId, verified: false, error: "Provider request failed." });
      }
    }
    return c.json({ action: "trash", verified: results.every((result) => result.verified), results });
  });

  app.post("/api/mailboxes/:id/rules/dry-run", async (c) => {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    if (!ctx.tokenKey) return c.json({ error: "Confirmation signing is not configured." }, 409);
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { sender?: string; action?: RuleAction; category?: InboxCategory };
    if (!body.sender || !body.action) return c.json({ error: "Sender and action are required." }, 400);
    const decision = assertRuleApply({ action: body.action, confirm: true, dryRun: false });
    if (!decision.ok) return c.json({ error: decision.error }, 400);
    const messages = await ctx.store.listMessages(workspace, mailbox.id);
    const preview = dryRunSenderRule(messages.map(toCleanup), { sender: body.sender, action: decision.action });
    const expiresAt = expiry(ctx.now());
    const token = await issueActionPermit(
      {
        workspaceId: workspace,
        mailboxId: mailbox.id,
        action: decision.action,
        messageIds: preview.matches.map((match) => match.id),
        sender: body.sender,
        expiresAt,
      },
      ctx.tokenKey,
    );
    return c.json({ ...preview, token, expiresAt, mailboxId: mailbox.id, category: body.category ?? null });
  });

  app.post("/api/mailboxes/:id/rules/apply", async (c) => {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    if (!ctx.tokenKey) return c.json({ error: "Confirmation signing is not configured.", applied: false }, 409);
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { token?: string; category?: InboxCategory; confirm?: boolean; action?: string };
    if (body.action === "trash" || body.confirm === true && !body.token) {
      return c.json({ error: "rule_permit_required", applied: false }, 409);
    }
    if (!body.token) return c.json({ error: "rule_permit_required", applied: false }, 409);
    const permit = await readActionPermit(body.token, ctx.tokenKey, ctx.now());
    if ("error" in permit) return c.json({ error: permit.error, applied: false }, 409);
    if (permit.workspaceId !== workspace || permit.mailboxId !== mailbox.id || !permit.sender) {
      return c.json({ error: "Not found" }, 404);
    }
    const decision = assertRuleApply({ action: permit.action, confirm: true, dryRun: false });
    if (!decision.ok) return c.json({ error: decision.error, applied: false }, 409);
    const messages = await ctx.store.listMessages(workspace, mailbox.id);
    const preview = dryRunSenderRule(messages.map(toCleanup), { sender: permit.sender, action: decision.action });
    const currentIds = preview.matches.map((match) => match.id).sort().join(",");
    if (currentIds !== [...permit.messageIds].sort().join(",")) return c.json({ error: "selection_changed", applied: false }, 409);
    const access = await helpers.accessToken(mailbox);
    const results = [];
    for (const match of preview.matches) {
      const message = messages.find((row) => row.providerMessageId === match.id);
      if (!message) continue;
      if (decision.action === "move" || decision.action === "label") {
        const chosen = body.category ?? "later";
        const applied = applyInboxCategory({ suggested: categoryFromLabels(message.labelIds).category ?? "needs_reply", chosen });
        message.labelIds = [...stripCategory(message.labelIds), ...categoryLabels(applied.category, decision.action === "label" ? "suggestion" : "applied", applied.corrected)];
        await ctx.store.upsertMessage(message);
        results.push({ id: match.id, action: decision.action, verified: false, state: decision.action === "label" ? "suggestion" : "applied" });
        continue;
      }
      if (!access || (mailbox.provider !== "gmail" && mailbox.provider !== "outlook")) {
        results.push({ id: match.id, action: decision.action, verified: false });
        continue;
      }
      try {
        if (decision.action === "read") {
          const result = mailbox.provider === "outlook" ? await outlookMarkRead(ctx.fetchImpl, access, match.id) : await gmailMarkRead(ctx.fetchImpl, access, match.id);
          results.push({ id: match.id, action: "read", verified: result.verified, providerStatus: result.providerStatus });
        } else {
          const result = mailbox.provider === "outlook" ? await outlookArchive(ctx.fetchImpl, access, match.id) : await gmailArchive(ctx.fetchImpl, access, match.id);
          results.push({ id: match.id, action: "archive", verified: result.verified, providerStatus: result.providerStatus, undoSupported: ARCHIVE_UNDO_SUPPORTED });
        }
      } catch {
        results.push({ id: match.id, action: decision.action, verified: false, error: "Provider request failed." });
      }
    }
    return c.json({ applied: true, dryRun: false, results });
  });
}
