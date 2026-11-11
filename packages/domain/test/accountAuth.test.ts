import { describe, expect, it } from "vitest";
import { clientDataMatches, credentialNotice } from "../src/index";

describe("account auth and credential expiry", () => {
  it("accepts a webauthn client data payload only for the issued challenge", () => {
    const challenge = "challenge-1";
    const json = JSON.stringify({ type: "webauthn.create", challenge, origin: "https://example.com" });
    expect(clientDataMatches({ clientDataJson: json, challenge, type: "webauthn.create" })).toBe(true);
    expect(clientDataMatches({ clientDataJson: json, challenge: "other", type: "webauthn.create" })).toBe(false);
  });

  it("notifies only inside the hour before a known expiry", () => {
    expect(credentialNotice({ now: "2026-11-11T00:00:00.000Z", expiresAt: "2026-11-11T00:30:00.000Z", status: "active" }).notify).toBe(true);
    expect(credentialNotice({ now: "2026-11-11T00:00:00.000Z", expiresAt: "2026-11-12T00:00:00.000Z", status: "active" }).notify).toBe(false);
    expect(credentialNotice({ now: "2026-11-11T00:00:00.000Z", expiresAt: null, status: "revoked" }).banner).toContain("revoked");
  });
});