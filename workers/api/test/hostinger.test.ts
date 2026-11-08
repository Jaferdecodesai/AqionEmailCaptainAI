import { describe, expect, it } from "vitest";
import { startHostinger } from "../src/providers/hostinger";

describe("hostinger", () => {
  it("returns deferred and does not call the network", async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      return new Response("");
    };
    await expect(startHostinger(fetchImpl)).resolves.toEqual({
      state: "deferred",
      message: "Hostinger is not available in this release.",
    });
    expect(calls).toBe(0);
  });
});
