import { describe, expect, it } from "vitest";
import {
  applyInboxCategory,
  assertRuleApply,
  cleanupGroups,
  dryRunSenderRule,
  issueActionPermit,
  readActionPermit,
  selectableIds,
  DRAFT_UNDO_SUPPORTED,
  isProtectedMessage,
  suggestInboxCategory,
  suggestWithCorrection,
  TRASH_UNDO_SUPPORTED,
} from "../src/index";

const now = "2026-11-08T12:00:00.000Z";

describe("inbox categories and cleanup", () => {
  it("suggests a category and only marks it applied when the customer chooses", () => {
    expect(suggestInboxCategory({ from: "news@example.com", subject: "Weekly digest" })).toMatchObject({
      category: "newsletters",
      state: "suggestion",
    });
    expect(suggestInboxCategory({ from: "a@example.com", subject: "Question", labelIds: ["IMPORTANT"] }).category).toBe(
      "important",
    );
    const applied = applyInboxCategory({ suggested: "newsletters", chosen: "later" });
    expect(applied).toEqual({ category: "later", state: "applied", corrected: true });
    expect(
      suggestWithCorrection({ from: "news@example.com", subject: "Weekly digest" }, [{ from: "news@example.com", category: "later" }])
        .reason,
    ).toBe("your earlier correction");
  });

  it("previews cleanup groups and refuses unconfirmed or protected messages", () => {
    const messages = [
      { id: "1", providerMessageId: "m1", from: "a@example.com", subject: "A", internalDate: "2026-10-01T00:00:00.000Z", size: 10, labelIds: ["INBOX"] },
      { id: "2", providerMessageId: "m2", from: "a@example.com", subject: "B", internalDate: "2026-11-07T00:00:00.000Z", size: 10, labelIds: ["STARRED"] },
      { id: "3", providerMessageId: "m3", from: "b@example.com", subject: "C", internalDate: "2026-11-07T00:00:00.000Z", size: 2_000_000, labelIds: [] },
    ];
    const grouped = cleanupGroups(messages, "sender", now);
    expect(grouped.excludedIds).toEqual(["m2"]);
    expect(grouped.groups.find((group) => group.key === "a@example.com")?.messageIds).toEqual(["m1"]);
    expect(isProtectedMessage(["EC_PINNED"])).toBe(true);
    expect(selectableIds(["m2"], grouped.groups)).toEqual({ ok: false, error: "unknown_message" });
    expect(selectableIds(["m1"], grouped.groups)).toEqual({ ok: true, messageIds: ["m1"] });
  });

  it("binds a cleanup permit to the account, ids, action, and expiry", async () => {
    const key = new Uint8Array(32).fill(3);
    const token = await issueActionPermit(
      {
        workspaceId: "ws-a",
        mailboxId: "mb-a",
        action: "trash",
        messageIds: ["m1"],
        expiresAt: "2026-11-08T12:10:00.000Z",
      },
      key,
    );
    expect(await readActionPermit(token, key, "2026-11-08T12:00:00.000Z")).toMatchObject({
      workspaceId: "ws-a",
      mailboxId: "mb-a",
      action: "trash",
      messageIds: ["m1"],
    });
    expect(await readActionPermit(token, key, "2026-11-08T12:11:00.000Z")).toEqual({ error: "expired" });
    expect(await readActionPermit(`${token}x`, key, "2026-11-08T12:00:00.000Z")).toEqual({ error: "invalid" });
  });

  it("dry-runs sender rules and refuses trash or an unconfirmed apply", () => {
    const messages = [
      { id: "1", providerMessageId: "m1", from: "alerts@shop.example", subject: "Sale", internalDate: now, size: 1, labelIds: [] },
      { id: "2", providerMessageId: "m2", from: "alerts@shop.example", subject: "Pinned", internalDate: now, size: 1, labelIds: ["PINNED"] },
    ];
    const preview = dryRunSenderRule(messages, { sender: "alerts@shop.example", action: "archive" });
    expect(preview).toMatchObject({ dryRun: true, applied: false });
    expect(preview.matches.map((match) => match.id)).toEqual(["m1"]);
    expect(assertRuleApply({ action: "trash", confirm: true, dryRun: false })).toEqual({ ok: false, error: "trash_not_allowed" });
    expect(assertRuleApply({ action: "archive", confirm: false, dryRun: true })).toEqual({ ok: false, error: "confirmation_required" });
    expect(assertRuleApply({ action: "read", confirm: true, dryRun: false })).toEqual({ ok: true, action: "read" });
  });

  it("promises undo only for trash and archive", () => {
    expect(TRASH_UNDO_SUPPORTED).toBe(true);
    expect(DRAFT_UNDO_SUPPORTED).toBe(false);
  });
});
