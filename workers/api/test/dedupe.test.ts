import { describe, expect, it } from "vitest";
import { acceptNotification } from "../src/sync/dedupe";

describe("notification dedupe", () => {
  it("accepts the first id and rejects the replay", async () => {
    const seen = new Set<string>();
    const store = {
      putIfAbsent: async (id: string) => {
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      },
    };
    expect(await acceptNotification(store, { provider: "gmail", mailboxId: "mb", notificationId: "n1" })).toBe(
      "accepted",
    );
    expect(await acceptNotification(store, { provider: "gmail", mailboxId: "mb", notificationId: "n1" })).toBe(
      "duplicate",
    );
  });
});
