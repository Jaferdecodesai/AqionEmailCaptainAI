export function renewalDue(input: { provider: "gmail" | "outlook"; expiresAt: string; now: string }): boolean {
  return Date.parse(input.expiresAt) - Date.parse(input.now) < 24 * 60 * 60 * 1000;
}
