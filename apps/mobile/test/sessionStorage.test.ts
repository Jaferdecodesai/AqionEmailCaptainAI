import { describe, expect, it } from "vitest";
import { SESSION_KEY, saveSession } from "../src/session/storage";

describe("device session", () => {
  it("stores only the EmailCaptain session key", async () => {
    const saved = new Map<string, string>();
    await saveSession(
      {
        setItem: async (key: string, value: string) => {
          saved.set(key, value);
        },
      },
      "session-token",
    );
    expect(SESSION_KEY).toBe("emailcaptain.session");
    expect([...saved.keys()]).toEqual(["emailcaptain.session"]);
    expect(SESSION_KEY.toLowerCase()).not.toMatch(/refresh|gmail|outlook/);
  });
});
