export const SESSION_KEY = "emailcaptain.session";

export async function saveSession(
  storage: { setItem(key: string, value: string): Promise<void> },
  sessionToken: string,
): Promise<void> {
  await storage.setItem(SESSION_KEY, sessionToken);
}

export async function loadSession(
  storage: { getItem(key: string): Promise<string | null> },
): Promise<string | null> {
  return storage.getItem(SESSION_KEY);
}
