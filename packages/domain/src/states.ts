export type ProviderId = "gmail" | "outlook" | "hostinger";

export type ConnectionState =
  | "unconfigured"
  | "not_connected"
  | "consent_required"
  | "admin_consent_required"
  | "connected"
  | "reconnect_required"
  | "deferred";

export function connectionLabel(state: ConnectionState): string {
  if (state === "connected") return "Connected";
  if (state === "reconnect_required") return "Sign-in needs attention";
  if (state === "admin_consent_required") return "Organization approval required";
  if (state === "deferred") return "Not in this release";
  if (state === "unconfigured") return "Not configured";
  if (state === "consent_required") return "Content processing not allowed";
  return "Ready to link";
}
