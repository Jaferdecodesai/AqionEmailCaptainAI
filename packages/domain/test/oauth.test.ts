import { describe, expect, it } from "vitest";
import { createOAuthState, createPkcePair, oauthTransactionExpired } from "../src/index";

describe("oauth transaction", () => {
  it("creates an S256 challenge that does not equal the verifier", async () => {
    const pair = await createPkcePair();
    expect(pair.method).toBe("S256");
    expect(pair.verifier).not.toBe(pair.challenge);
    expect(pair.verifier.length).toBeGreaterThan(40);
  });

  it("expires a transaction after 10 minutes", () => {
    const created = "2026-11-08T00:00:00.000Z";
    expect(oauthTransactionExpired(created, "2026-11-08T00:09:59.000Z")).toBe(false);
    expect(oauthTransactionExpired(created, "2026-11-08T00:10:01.000Z")).toBe(true);
    expect(createOAuthState().length).toBeGreaterThan(20);
  });
});
