export function clientDataMatches(input: { clientDataJson: string; challenge: string; type: "webauthn.create" | "webauthn.get" }): boolean {
  try {
    const parsed = JSON.parse(input.clientDataJson) as { challenge?: string; type?: string };
    return parsed.challenge === input.challenge && parsed.type === input.type;
  } catch {
    return false;
  }
}

export function credentialNotice(input: {
  now: string;
  expiresAt: string | null;
  status: "active" | "revoked" | "auth_failed";
}): { banner: string | null; notify: boolean } {
  if (input.status === "revoked" || input.status === "auth_failed") {
    return { banner: "This mailbox credential was revoked or rejected. Connect it again.", notify: true };
  }
  if (!input.expiresAt) return { banner: null, notify: false };
  const remaining = Date.parse(input.expiresAt) - Date.parse(input.now);
  if (Number.isNaN(remaining)) return { banner: null, notify: false };
  if (remaining <= 0) return { banner: "This mailbox credential has expired. Connect it again.", notify: true };
  if (remaining <= 60 * 60 * 1000) {
    return { banner: "This mailbox credential expires within one hour. Connect it again before it stops working.", notify: true };
  }
  return { banner: null, notify: false };
}
