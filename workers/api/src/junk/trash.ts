export async function moveToTrash(
  deps: {
    providerTrash: () => Promise<{ previousLabelIds: string[] }>;
    record: (action: { action: string; previous: string[] }) => Promise<void>;
  },
  _input: { workspaceId: string; mailboxId: string; providerMessageId: string },
): Promise<{ action: "move_to_trash"; previousLabelIds: string[] }> {
  const result = await deps.providerTrash();
  await deps.record({ action: "move_to_trash", previous: result.previousLabelIds });
  return { action: "move_to_trash", previousLabelIds: result.previousLabelIds };
}

export async function undoTrash(
  deps: {
    providerUndo: (previous: string[]) => Promise<void>;
    record: (action: { action: string; previous: string[] }) => Promise<void>;
  },
  input: { workspaceId: string; mailboxId: string; providerMessageId: string; previousLabelIds: string[] },
): Promise<void> {
  await deps.providerUndo(input.previousLabelIds);
  await deps.record({ action: "undo_trash", previous: input.previousLabelIds });
}
