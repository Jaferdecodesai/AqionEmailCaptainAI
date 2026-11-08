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

export type ProviderReplyEvidence = {
  source: "provider_sync";
  workspaceId: string;
  mailboxId: string;
  providerMessageId: string;
  threadId: string;
  replyMessageId: string;
  fromAddress: string;
  mailboxAddress: string;
};

function addressOnly(value: string): string {
  const match = value.match(/<([^>]+)>/);
  return (match?.[1] ?? value).trim().toLowerCase();
}

export function findProviderReply(input: {
  workspaceId: string;
  mailboxId: string;
  mailboxAddress: string;
  originalMessageId: string;
  threadId: string;
  originalDate: string;
  messages: { providerMessageId: string; threadId: string; from: string; internalDate: string }[];
}): ProviderReplyEvidence | null {
  const owner = addressOnly(input.mailboxAddress);
  if (!owner || !input.threadId) return null;
  const originalTime = Date.parse(input.originalDate);
  const reply = input.messages.find((message) => {
    if (message.providerMessageId === input.originalMessageId) return false;
    if (message.threadId !== input.threadId) return false;
    if (addressOnly(message.from) !== owner) return false;
    const time = Date.parse(message.internalDate);
    return !Number.isNaN(time) && (Number.isNaN(originalTime) || time >= originalTime);
  });
  if (!reply) return null;
  return {
    source: "provider_sync",
    workspaceId: input.workspaceId,
    mailboxId: input.mailboxId,
    providerMessageId: input.originalMessageId,
    threadId: input.threadId,
    replyMessageId: reply.providerMessageId,
    fromAddress: reply.from,
    mailboxAddress: input.mailboxAddress,
  };
}

export function cancelReminderForProviderReply(
  reminder: Reminder,
  evidence: ProviderReplyEvidence,
): (Reminder & { reason: "provider_reply"; replied: true }) | { error: "no_reply_evidence" } {
  if (evidence.source !== "provider_sync") return { error: "no_reply_evidence" };
  if (evidence.mailboxId !== reminder.mailboxId) return { error: "no_reply_evidence" };
  if (evidence.providerMessageId !== reminder.providerMessageId) return { error: "no_reply_evidence" };
  if (!evidence.replyMessageId || evidence.replyMessageId === reminder.providerMessageId) return { error: "no_reply_evidence" };
  if (addressOnly(evidence.fromAddress) !== addressOnly(evidence.mailboxAddress)) return { error: "no_reply_evidence" };
  return { ...reminder, status: "cancelled", reason: "provider_reply", replied: true };
}

export function cancelReminderManually(reminder: Reminder): Reminder & { reason: "manual"; replied: false } {
  return { ...reminder, status: "cancelled", reason: "manual", replied: false };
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
