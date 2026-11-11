import { describe, expect, it } from "vitest";
import { decryptRefreshToken, encryptRefreshToken } from "../src/crypto/tokens";

describe("refresh token encryption", () => {
  it("round-trips and does not store the plaintext", async () => {
    const key = new Uint8Array(32).fill(7);
    const ciphertext = await encryptRefreshToken("refresh-token-value", key);
    expect(ciphertext.includes("refresh-token-value")).toBe(false);
    expect(await decryptRefreshToken(ciphertext, key)).toBe("refresh-token-value");
  });
});
