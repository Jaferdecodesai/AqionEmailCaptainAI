import { describe, expect, it } from "vitest";
import {
  ADMIN_CONSENT_COPY,
  ASSISTANCE_OFF_COPY,
  BODY_PROCESSING_CONSENT,
  CHARGING_BANNER,
  GMAIL_SCOPE_EXPLANATION,
  HOSTINGER_DEFERRED_COPY,
  OAUTH_UNCONFIGURED_COPY,
  OUTLOOK_SCOPE_EXPLANATION,
  UNSAVED_DRAFT_WARNING,
} from "../src/index";

describe("consent copy", () => {
  it("tells the customer that gmail.modify can send and EmailCaptain does not send", () => {
    expect(GMAIL_SCOPE_EXPLANATION).toContain("gmail.modify");
    expect(GMAIL_SCOPE_EXPLANATION).toContain("includes the ability to read, change, and send mail");
    expect(GMAIL_SCOPE_EXPLANATION).toContain("EmailCaptain AI has no send action");
    expect(GMAIL_SCOPE_EXPLANATION).toContain("Google does not offer a drafts-only permission");
  });

  it("does not claim organization-wide Outlook approval", () => {
    expect(OUTLOOK_SCOPE_EXPLANATION).toContain("does not request Mail.Send");
    expect(OUTLOOK_SCOPE_EXPLANATION).toContain("does not claim that approval has already been granted");
    expect(ADMIN_CONSENT_COPY).toContain("does not treat this as approval for every organization");
  });

  it("states charging, Hostinger, assistance, and unsaved drafts honestly", () => {
    expect(CHARGING_BANNER).toBe(
      "AED 50 for one mailbox and 10 documents a month. AED 100 for two mailboxes and 15 documents a month each. AED 150 for three mailboxes and 20 documents a month each. Billing period: unconfirmed. Charging is off.",
    );
    expect(HOSTINGER_DEFERRED_COPY).toBe("Hostinger is not available in this release.");
    expect(OAUTH_UNCONFIGURED_COPY).toBe("Provider connection is not configured.");
    expect(ASSISTANCE_OFF_COPY).toBe("Assistance is off.");
    expect(BODY_PROCESSING_CONSENT).toContain("does not store the message body or attachments");
    expect(UNSAVED_DRAFT_WARNING).toContain("does not keep a copy");
  });
});
