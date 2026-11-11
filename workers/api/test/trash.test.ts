import { describe, expect, it } from "vitest";
import { moveToTrash, undoTrash } from "../src/junk/trash";

describe("trash", () => {
  it("stores the previous labels and restores them on undo", async () => {
    const actions: { action: string; previous: string[] }[] = [];
    const trashed = await moveToTrash(
      {
        providerTrash: async () => ({ previousLabelIds: ["INBOX", "IMPORTANT"] }),
        record: async (action) => {
          actions.push(action);
        },
      },
      { workspaceId: "ws", mailboxId: "mb", providerMessageId: "m1" },
    );
    expect(trashed.action).toBe("move_to_trash");
    await undoTrash(
      {
        providerUndo: async (previous) => {
          expect(previous).toEqual(["INBOX", "IMPORTANT"]);
        },
        record: async (action) => {
          actions.push(action);
        },
      },
      { workspaceId: "ws", mailboxId: "mb", providerMessageId: "m1", previousLabelIds: trashed.previousLabelIds },
    );
    expect(actions.map((action) => action.action)).toEqual(["move_to_trash", "undo_trash"]);
  });
});
