import type { Context, Hono } from "hono";
import {
  ARCHIVE_UNDO_SUPPORTED,
  applyInboxCategory,
  assertRuleApply,
  categoryFromLabels,
  categoryLabels,
  cleanupGroups,
  confirmedSelection,
  dryRunSenderRule,
  isProtectedMessage,
  suggestWithCorrection,
  type InboxCategory,
  type RuleAction,
} from "@emailcapain/domain";
import { gmailArchive, gmailMarkRead, gmailUndoArchive } from "../providers/gmail";
import { outlookArchive, outlookMarkRead, outlookUndoArchive } from "../providers/outlook";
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

  app.get("/api/mailboxes/:id/cleanup", async (c) => {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const by = c.req.query("by") === "age" || c.req.query("by") === "size" ? c.req.query("by") : "sender";
    const messages = await ctx.store.listMessages(workspace, mailbox.id);
    const preview = cleanupGroups(messages.map(toCleanup), by, ctx.now());
    return c.json({ by, ...preview, autoTrash: false });
  });

  app.post("/api/mailboxes/:id/cleanup", async (c) => {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { confirmed?: boolean; messageIds?: string[]; by?: "sender" | "age" | "size" };
    const messages = await ctx.store.listMessages(workspace, mailbox.id);
    const preview = cleanupGroups(messages.map(toCleanup), body.by === "age" || body.by === "size" ? body.by : "sender", ctx.now());
    const selection = confirmedSelection(body.messageIds ?? [], preview.groups, body.confirmed === true);
    if (!selection.ok) return c.json({ error: selection.error, verified: false }, 409);
    return c.json({
      confirmed: true,
      messageIds: selection.messageIds,
      excludedIds: preview.excludedIds,
      verified: false,
      note: "Call trash for each confirmed id. This preview does not trash by itself.",
    });
  });

  app.post("/api/mailboxes/:id/rules/dry-run", async (c) => {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { sender?: string; action?: RuleAction };
    if (!body.sender || !body.action) return c.json({ error: "Sender and action are required." }, 400);
    if (assertRuleApply({ action: body.action, confirm: true, dryRun: false }).ok === false && body.action !== "label" && body.action !== "move" && body.action !== "read" && body.action !== "archive") {
      return c.json({ error: "trash_not_allowed" }, 400);
    }
    const messages = await ctx.store.listMessages(workspace, mailbox.id);
    return c.json(dryRunSenderRule(messages.map(toCleanup), { sender: body.sender, action: body.action }));
  });

  app.post("/api/mailboxes/:id/rules/apply", async (c) => {
    const blocked = helpers.denied(c);
    if (blocked) return blocked;
    const workspace = helpers.workspaceId(c)!;
    const mailbox = await helpers.mailboxFor(workspace, c.req.param("id"));
    if (!mailbox) return c.json({ error: "Not found" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { sender?: string; action?: string; confirm?: boolean; dryRun?: boolean; category?: InboxCategory };
    const decision = assertRuleApply({ action: body.action ?? "", confirm: body.confirm, dryRun: body.dryRun });
    if (!decision.ok) return c.json({ error: decision.error, applied: false }, 409);
    if (!body.sender) return c.json({ error: "Sender is required.", applied: false }, 400);
    const messages = await ctx.store.listMessages(workspace, mailbox.id);
    const preview = dryRunSenderRule(messages.map(toCleanup), { sender: body.sender, action: decision.action });
    const token = await helpers.accessToken(mailbox);
    const results = [];
    for (const match of preview.matches) {
      const message = messages.find((row) => row.providerMessageId === match.id);
      if (!message) continue;
      if (decision.action === "move" && body.category) {
        const applied = applyInboxCategory({ suggested: categoryFromLabels(message.labelIds).category ?? "needs_reply", chosen: body.category });
        message.labelIds = [...stripCategory(message.labelIds), ...categoryLabels(applied.category, "applied", applied.corrected)];
        await ctx.store.upsertMessage(message);
        results.push({ id: match.id, action: decision.action, verified: false });
        continue;
      }
      if (decision.action === "label") {
        message.labelIds = [...message.labelIds.filter((label) => label !== "EC_SUGGESTION"), "EC_SUGGESTION"];
        await ctx.store.upsertMessage(message);
        results.push({ id: match.id, action: decision.action, verified: false, state: "suggestion" });
        continue;
      }
      if (!token || (mailbox.provider !== "gmail" && mailbox.provider !== "outlook")) {
        results.push({ id: match.id, action: decision.action, verified: false });
        continue;
      }
      try {
        if (decision.action === "read") {
          const result = mailbox.provider === "outlook" ? await outlookMarkRead(ctx.fetchImpl, token, match.id) : await gmailMarkRead(ctx.fetchImpl, token, match.id);
          results.push({ id: match.id, action: "read", verified: result.verified, providerStatus: result.providerStatus });
        } else {
          const result = mailbox.provider === "outlook" ? await outlookArchive(ctx.fetchImpl, token, match.id) : await gmailArchive(ctx.fetchImpl, token, match.id);
          results.push({ id: match.id, action: "archive", verified: result.verified, providerStatus: result.providerStatus, undoSupported: ARCHIVE_UNDO_SUPPORTED });
        }
      } catch {
        results.push({ id: match.id, action: decision.action, verified: false, error: "Provider request failed." });
      }
    }
    return c.json({ applied: true, dryRun: false, results });
  });
}
