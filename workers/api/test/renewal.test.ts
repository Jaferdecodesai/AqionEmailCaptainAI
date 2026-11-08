import { describe, expect, it } from "vitest";
import { renewalDue } from "../src/renewal/schedule";

describe("renewal", () => {
  it("renews a gmail watch that expires within one day", () => {
    expect(
      renewalDue({ provider: "gmail", expiresAt: "2026-11-09T00:00:00.000Z", now: "2026-11-08T12:00:00.000Z" }),
    ).toBe(true);
    expect(
      renewalDue({ provider: "gmail", expiresAt: "2026-11-12T00:00:00.000Z", now: "2026-11-08T12:00:00.000Z" }),
    ).toBe(false);
  });
});
