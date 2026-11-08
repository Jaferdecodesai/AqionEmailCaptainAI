function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export async function createPkcePair(): Promise<{ verifier: string; challenge: string; method: "S256" }> {
  const verifierBytes = crypto.getRandomValues(new Uint8Array(32));
  const verifier = base64Url(verifierBytes);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: base64Url(new Uint8Array(digest)), method: "S256" };
}

export function createOAuthState(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(24)));
}

export function oauthTransactionExpired(createdAt: string, now: string): boolean {
  return Date.parse(now) - Date.parse(createdAt) > 10 * 60 * 1000;
}
