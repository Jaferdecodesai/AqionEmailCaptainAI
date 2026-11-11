export const API_ROUTES = [
  { method: "GET", path: "/api/health" },
  { method: "GET", path: "/api/session" },
  { method: "POST", path: "/api/waitlist" },
  { method: "POST", path: "/api/workspaces" },
  { method: "GET", path: "/api/mailboxes" },
  { method: "POST", path: "/api/mailboxes/gmail/start" },
  { method: "GET", path: "/api/mailboxes/gmail/callback" },
  { method: "POST", path: "/api/mailboxes/outlook/start" },
  { method: "POST", path: "/api/mailboxes/imap" },
  { method: "GET", path: "/api/mailboxes/outlook/callback" },
  { method: "POST", path: "/api/mailboxes/:id/disconnect" },
  { method: "GET", path: "/api/mailboxes/:id/messages" },
  { method: "POST", path: "/api/mailboxes/:id/messages/:messageId/label-suggestion" },
  { method: "POST", path: "/api/mailboxes/:id/messages/:messageId/apply-label" },
  { method: "POST", path: "/api/mailboxes/:id/messages/:messageId/trash" },
  { method: "POST", path: "/api/mailboxes/:id/messages/:messageId/undo-trash" },
  { method: "POST", path: "/api/mailboxes/:id/messages/:messageId/archive" },
  { method: "POST", path: "/api/mailboxes/:id/messages/:messageId/undo-archive" },
  { method: "POST", path: "/api/mailboxes/:id/messages/:messageId/category" },
  { method: "POST", path: "/api/mailboxes/:id/messages/:messageId/read" },
  { method: "GET", path: "/api/mailboxes/:id/cleanup" },
  { method: "POST", path: "/api/mailboxes/:id/cleanup/preview" },
  { method: "POST", path: "/api/mailboxes/:id/cleanup" },
  { method: "POST", path: "/api/mailboxes/:id/rules/dry-run" },
  { method: "POST", path: "/api/mailboxes/:id/rules/apply" },
  { method: "POST", path: "/api/mailboxes/:id/drafts" },
  { method: "GET", path: "/api/mailboxes/:id/drafts" },
  { method: "GET", path: "/api/reminders" },
  { method: "POST", path: "/api/reminders" },
  { method: "PATCH", path: "/api/reminders/:id" },
  { method: "POST", path: "/api/documents" },
  { method: "GET", path: "/api/documents" },
  { method: "POST", path: "/api/auth/register" },
  { method: "POST", path: "/api/auth/webauthn/options" },
  { method: "POST", path: "/api/auth/webauthn/finish" },
  { method: "POST", path: "/api/mailboxes/:id/credential-health" },
  { method: "GET", path: "/api/notifications" },
  { method: "GET", path: "/api/drive/sandbox" },
  { method: "GET", path: "/api/billing" },
  { method: "POST", path: "/api/billing/plan-intent" },
  { method: "GET", path: "/api/consent" },
  { method: "POST", path: "/api/consent" },
  { method: "POST", path: "/api/hooks/gmail" },
  { method: "POST", path: "/api/hooks/outlook" },
] as const;

export function assertNoSendRoute(routes: readonly { method: string; path: string }[]): void {
  for (const route of routes) {
    if (/send/i.test(route.path) || /send/i.test(route.method)) {
      throw new Error(`send route ${route.method} ${route.path}`);
    }
  }
}
