import type { FetchLike } from "../providers/guard";
import type { ExchangeCode, ExchangeRefresh } from "../http/workspaceRoutes";

export type OAuthClientEnv = {
  GMAIL_CLIENT_ID?: string;
  GMAIL_CLIENT_SECRET?: string;
  OUTLOOK_CLIENT_ID?: string;
  OUTLOOK_CLIENT_SECRET?: string;
};

function client(env: OAuthClientEnv, provider: "gmail" | "outlook"): { id: string; secret: string } | null {
  if (provider === "gmail") {
    if (!env.GMAIL_CLIENT_ID || !env.GMAIL_CLIENT_SECRET) return null;
    return { id: env.GMAIL_CLIENT_ID, secret: env.GMAIL_CLIENT_SECRET };
  }
  if (!env.OUTLOOK_CLIENT_ID || !env.OUTLOOK_CLIENT_SECRET) return null;
  return { id: env.OUTLOOK_CLIENT_ID, secret: env.OUTLOOK_CLIENT_SECRET };
}

function tokenUrl(provider: "gmail" | "outlook"): string {
  return provider === "gmail"
    ? "https://oauth2.googleapis.com/token"
    : "https://login.microsoftonline.com/common/oauth2/v2.0/token";
}

async function tokenRequest(
  fetchImpl: FetchLike,
  provider: "gmail" | "outlook",
  credentials: { id: string; secret: string },
  fields: Record<string, string>,
): Promise<{ access_token?: string; refresh_token?: string; error?: string; error_description?: string }> {
  const body = new URLSearchParams({ client_id: credentials.id, client_secret: credentials.secret, ...fields });
  const response = await fetchImpl(tokenUrl(provider), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const json = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!response.ok && !json.error) return { error: "token_request_failed", error_description: String(response.status) };
  return json;
}

async function accountAddress(fetchImpl: FetchLike, provider: "gmail" | "outlook", accessToken: string): Promise<string> {
  if (!accessToken) return "";
  const url =
    provider === "gmail"
      ? "https://www.googleapis.com/oauth2/v2/userinfo"
      : "https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName";
  const response = await fetchImpl(url, { headers: { authorization: `Bearer ${accessToken}` } });
  if (!response.ok) return "";
  const json = (await response.json()) as { email?: string; mail?: string; userPrincipalName?: string };
  return json.email || json.mail || json.userPrincipalName || "";
}

export function createProviderExchanges(env: OAuthClientEnv): { exchangeCode?: ExchangeCode; exchangeRefresh?: ExchangeRefresh } {
  const exchangeRefresh: ExchangeRefresh = async ({ provider, refreshToken, fetchImpl }) => {
    const credentials = client(env, provider);
    if (!credentials) throw new Error("oauth client is not configured");
    const json = await tokenRequest(fetchImpl, provider, credentials, {
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    });
    if (!json.access_token) throw new Error("token refresh failed");
    return { accessToken: json.access_token };
  };
  const exchangeCode: ExchangeCode = async ({ provider, code, codeVerifier, redirectUri, fetchImpl }) => {
    const credentials = client(env, provider);
    if (!credentials) return { error: "not_configured", errorDescription: "oauth client is not configured" };
    const json = await tokenRequest(fetchImpl, provider, credentials, {
      grant_type: "authorization_code",
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri,
    });
    if (json.error || !json.refresh_token) {
      return { error: json.error ?? "token_request_failed", errorDescription: json.error_description ?? "" };
    }
    const emailAddress = await accountAddress(fetchImpl, provider, json.access_token ?? "");
    return { refreshToken: json.refresh_token, accessToken: json.access_token ?? "", emailAddress };
  };
  if (!client(env, "gmail") && !client(env, "outlook")) return {};
  return { exchangeCode, exchangeRefresh };
}
