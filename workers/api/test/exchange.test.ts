import { describe, expect, it, vi } from "vitest";
import { createProviderExchanges } from "../src/oauth/exchange";

describe("provider token exchange", () => {
  it("posts a refresh grant and returns only an access token", async () => {
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      expect(url).toBe("https://oauth2.googleapis.com/token");
      expect(String(init?.body)).toContain("grant_type=refresh_token");
      expect(String(init?.body)).not.toContain("Mail.Send");
      return new Response(JSON.stringify({ access_token: "access-1", refresh_token: "should-not-leak" }), { status: 200 });
    });
    const { exchangeRefresh } = createProviderExchanges({
      GMAIL_CLIENT_ID: "google-client",
      GMAIL_CLIENT_SECRET: "google-secret",
    });
    const result = await exchangeRefresh!({ provider: "gmail", refreshToken: "refresh-secret", fetchImpl });
    expect(result).toEqual({ accessToken: "access-1" });
    expect(JSON.stringify(result)).not.toContain("refresh-secret");
    expect(JSON.stringify(result)).not.toContain("should-not-leak");
  });

  it("reads the mailbox address while exchanging an authorization code", async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes("oauth2.googleapis.com/token")) {
        return new Response(JSON.stringify({ access_token: "access-1", refresh_token: "refresh-1" }), { status: 200 });
      }
      if (url.includes("userinfo")) return new Response(JSON.stringify({ email: "owner@example.com" }), { status: 200 });
      throw new Error(url);
    });
    const { exchangeCode } = createProviderExchanges({ GMAIL_CLIENT_ID: "google-client", GMAIL_CLIENT_SECRET: "google-secret" });
    await expect(
      exchangeCode!({
        provider: "gmail",
        code: "code-1",
        codeVerifier: "verifier",
        redirectUri: "https://app.example/api/mailboxes/gmail/callback",
        fetchImpl,
      }),
    ).resolves.toMatchObject({ refreshToken: "refresh-1", emailAddress: "owner@example.com" });
  });

  it("stays unwired when the client secret is absent", () => {
    expect(createProviderExchanges({ GMAIL_CLIENT_ID: "google-client" })).toEqual({});
    expect(createProviderExchanges({})).toEqual({});
  });
});