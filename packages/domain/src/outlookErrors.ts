export function classifyOutlookOAuthError(input: {
  error: string | null;
  errorDescription: string | null;
}): "admin_consent_required" | "reconnect_required" | "not_connected" {
  const description = input.errorDescription ?? "";
  const admin =
    (input.error === "access_denied" || input.error === "consent_required") &&
    (/AADSTS65001|AADSTS90094/.test(description) || /admin consent/i.test(description));
  if (admin) return "admin_consent_required";
  if (input.error === "consent_required") return "reconnect_required";
  return "not_connected";
}
