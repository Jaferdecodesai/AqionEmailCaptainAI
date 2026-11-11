import { cancelReminderForProviderReply, findProviderReply } from "@emailcapain/domain";
import type { MailboxAccount, WorkspaceStore } from "../http/store";

export async function reconcileProviderReplies(
  store: WorkspaceStore,
  mailbox: MailboxAccount,
): Promise<{ id: string; reason: "provider_reply"; replyMessageId: string }[]> {
  const reminders = (await store.listReminders(mailbox.workspaceId)).filter(
    (reminder) => reminder.mailboxId === mailbox.id && reminder.status !== "cancelled",
  );
  const messages = await store.listMessages(mailbox.workspaceId, mailbox.id);
  const cancelled = [];
  for (const reminder of reminders) {
    const original = messages.find((message) => message.providerMessageId === reminder.providerMessageId);
    if (!original) continue;
    const evidence = findProviderReply({
      workspaceId: mailbox.workspaceId,
      mailboxId: mailbox.id,
      mailboxAddress: mailbox.emailAddress,
      originalMessageId: original.providerMessageId,
      threadId: original.providerThreadId,
      originalDate: original.internalDate,
      messages: messages.map((message) => ({
        providerMessageId: message.providerMessageId,
        threadId: message.providerThreadId,
        from: message.fromAddress,
        internalDate: message.internalDate,
      })),
    });
    if (!evidence) continue;
    const next = cancelReminderForProviderReply(reminder, evidence);
    if ("error" in next) continue;
    await store.updateReminder({ ...reminder, status: "cancelled" });
    cancelled.push({ id: reminder.id, reason: "provider_reply" as const, replyMessageId: evidence.replyMessageId });
  }
  return cancelled;
}
