export async function acceptNotification(
  store: { putIfAbsent: (id: string) => Promise<boolean> },
  input: { provider: string; mailboxId: string; notificationId: string },
): Promise<"accepted" | "duplicate"> {
  const key = `${input.provider}:${input.mailboxId}:${input.notificationId}`;
  const inserted = await store.putIfAbsent(key);
  return inserted ? "accepted" : "duplicate";
}
