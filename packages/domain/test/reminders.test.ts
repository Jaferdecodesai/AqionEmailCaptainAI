import { describe, expect, it } from "vitest";
import {
  cancelReminderForProviderReply,
  cancelReminderManually,
  createReminder,
  dueReminders,
  findProviderReply,
  reminderView,
  scheduleReminder,
} from "../src/index";

describe("reminders", () => {
  it("starts pending with no time and becomes scheduled only with a time", () => {
    const pending = createReminder({ mailboxId: "mb", providerMessageId: "m", note: "Call back" });
    expect(pending.status).toBe("pending");
    expect(pending.scheduledFor).toBeNull();
    expect(pending.channel).toBe("in_app");
    const scheduled = scheduleReminder(pending, "2026-11-09T09:00:00.000Z");
    expect(scheduled.status).toBe("scheduled");
    expect(scheduled.scheduledFor).toBe("2026-11-09T09:00:00.000Z");
  });

  it("returns only in-app reminders whose time has arrived", () => {
    const pending = createReminder({ mailboxId: "mb", providerMessageId: "m", note: "Later" });
    const scheduled = scheduleReminder(
      createReminder({ mailboxId: "mb", providerMessageId: "m2", note: "Now" }),
      "2026-11-08T08:00:00.000Z",
    );
    const future = scheduleReminder(
      createReminder({ mailboxId: "mb", providerMessageId: "m3", note: "Future" }),
      "2026-11-10T08:00:00.000Z",
    );
    expect(dueReminders([pending, scheduled, future], "2026-11-08T09:00:00.000Z").map((item) => item.note)).toEqual([
      "Now",
    ]);
  });

  it("cancels from a synced reply in the same mailbox and keeps manual cancel separate", () => {
    const scheduled = scheduleReminder(
      createReminder({ mailboxId: "mb", providerMessageId: "m", note: "Follow up" }),
      "2026-11-08T08:00:00.000Z",
    );
    expect(reminderView(scheduled, "2026-11-08T09:00:00.000Z")).toBe("due");
    const missing = findProviderReply({
      workspaceId: "ws",
      mailboxId: "mb",
      mailboxAddress: "owner@example.com",
      originalMessageId: "m",
      threadId: "t1",
      originalDate: "2026-11-01T00:00:00.000Z",
      messages: [{ providerMessageId: "other", threadId: "t1", from: "stranger@example.com", internalDate: "2026-11-02T00:00:00.000Z" }],
    });
    expect(missing).toBeNull();
    const evidence = findProviderReply({
      workspaceId: "ws",
      mailboxId: "mb",
      mailboxAddress: "owner@example.com",
      originalMessageId: "m",
      threadId: "t1",
      originalDate: "2026-11-01T00:00:00.000Z",
      messages: [
        { providerMessageId: "m", threadId: "t1", from: "client@example.com", internalDate: "2026-11-01T00:00:00.000Z" },
        { providerMessageId: "reply", threadId: "t1", from: "Owner <owner@example.com>", internalDate: "2026-11-02T00:00:00.000Z" },
      ],
    });
    expect(cancelReminderForProviderReply(scheduled, evidence!)).toMatchObject({ status: "cancelled", reason: "provider_reply", replied: true });
    expect(cancelReminderForProviderReply(scheduled, { ...evidence!, mailboxId: "other-mailbox" })).toEqual({ error: "no_reply_evidence" });
    expect(cancelReminderManually(scheduled)).toMatchObject({ status: "cancelled", reason: "manual", replied: false });
  });
});
