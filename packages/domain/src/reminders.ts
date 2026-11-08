export type ReminderStatus = "pending" | "scheduled" | "completed" | "cancelled";

export type Reminder = {
  mailboxId: string;
  providerMessageId: string;
  note: string;
  status: ReminderStatus;
  channel: "in_app";
  scheduledFor: string | null;
};

export function createReminder(input: {
  mailboxId: string;
  providerMessageId: string;
  note: string;
}): Reminder {
  return { ...input, status: "pending", channel: "in_app", scheduledFor: null };
}

export function scheduleReminder(reminder: Reminder, scheduledFor: string): Reminder {
  return { ...reminder, status: "scheduled", scheduledFor };
}

export const REMINDER_TIMEZONE = "Asia/Dubai" as const;

export type ReminderViewStatus = "pending" | "scheduled" | "due" | "cancelled";

/** Due is derived from the scheduled instant. It is not a delivery event. */
export function reminderView(reminder: Reminder, nowIso: string): ReminderViewStatus {
  if (reminder.status === "cancelled") return "cancelled";
  if (reminder.status !== "scheduled" || reminder.scheduledFor === null) return "pending";
  return Date.parse(reminder.scheduledFor) <= Date.parse(nowIso) ? "due" : "scheduled";
}

export function cancelReminderForReply(
  reminder: Reminder,
  evidence: { replied?: boolean },
): Reminder | { error: "no_reply_evidence" } {
  if (evidence.replied !== true) return { error: "no_reply_evidence" };
  return { ...reminder, status: "cancelled", scheduledFor: reminder.scheduledFor };
}

export function dubaiLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: REMINDER_TIMEZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function dueReminders(reminders: readonly Reminder[], nowIso: string): Reminder[] {
  const now = Date.parse(nowIso);
  return reminders.filter(
    (reminder) =>
      reminder.status === "scheduled" &&
      reminder.channel === "in_app" &&
      reminder.scheduledFor !== null &&
      Date.parse(reminder.scheduledFor) <= now,
  );
}
