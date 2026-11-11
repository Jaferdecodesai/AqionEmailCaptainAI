import {
  ASSISTANCE_OFF_COPY,
  CHARGING_BANNER,
  OAUTH_UNCONFIGURED_COPY,
  UNSAVED_DRAFT_WARNING,
} from "@emailcapain/domain";

export function billingLines(): string[] {
  return [CHARGING_BANNER, "No payment is collected in this preview."];
}

export function mailboxLines(input: { oauthMode: "unconfigured"; hostinger: "imap" }): string[] {
  const lines = [OAUTH_UNCONFIGURED_COPY, "Hostinger IMAP is imap.hostinger.com port 993 with TLS."];
  if (input.oauthMode !== "unconfigured") lines.push("Linked");
  return lines;
}

export function draftLines(input: { providerDraftId: string | null; assistanceEnabled: boolean }): string[] {
  const lines = [
    input.providerDraftId ? "Saved in the provider Drafts folder" : UNSAVED_DRAFT_WARNING,
  ];
  if (!input.assistanceEnabled) lines.push(ASSISTANCE_OFF_COPY);
  return lines;
}

export function reminderLines(reminders: { status: "pending" | "scheduled" }[]): string[] {
  return reminders.map((reminder) => (reminder.status === "scheduled" ? "Scheduled" : "Pending"));
}
