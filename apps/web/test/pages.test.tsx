import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  ADMIN_CONSENT_COPY,
  ASSISTANCE_OFF_COPY,
  BODY_PROCESSING_CONSENT,
  CHARGING_BANNER,
  GMAIL_SCOPE_EXPLANATION,
  OUTLOOK_SCOPE_EXPLANATION,
  PREVIEW_CONNECT_BANNER,
  PRODUCT_NAME,
  UNSAVED_DRAFT_WARNING,
} from "@emailcapain/domain";
import { BillingPage } from "../src/pages/BillingPage";
import { ConsentPage } from "../src/pages/ConsentPage";
import { DraftPage } from "../src/pages/DraftPage";
import { LandingPage } from "../src/pages/LandingPage";
import { MailboxesPage } from "../src/pages/MailboxesPage";
import { RemindersPage } from "../src/pages/RemindersPage";
import { TriagePage } from "../src/pages/TriagePage";

afterEach(() => cleanup());

describe("honest pages", () => {
  it("names EmailCaptain and shows the charging banner without a pay button", () => {
    render(<LandingPage />);
    expect(screen.getAllByText(PRODUCT_NAME).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Automate Your Emails Using Agentic AI" })).toBeTruthy();
    render(<BillingPage />);
    expect(screen.getByText(CHARGING_BANNER)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /pay|subscribe|charged/i })).toBeNull();
  });

  it("shows unconfigured providers, deferred Hostinger, and tenant-specific admin consent", () => {
    render(
      <MailboxesPage
        oauthMode="unconfigured"
        mailboxes={[
          { provider: "gmail", connectionState: "unconfigured", emailAddress: "" },
          { provider: "outlook", connectionState: "admin_consent_required", emailAddress: "a@contoso.com" },
          { provider: "hostinger", connectionState: "deferred", emailAddress: "" },
        ]}
      />,
    );
    expect(screen.getByText(PREVIEW_CONNECT_BANNER)).toBeTruthy();
    expect(screen.getByText(/imap\.hostinger\.com port 993 with TLS/)).toBeTruthy();
    expect(screen.queryByText("Coming later")).toBeNull();
    expect(screen.getByText(ADMIN_CONSENT_COPY)).toBeTruthy();
    expect(screen.queryByText(/^Connected as/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Connect Gmail" })).toBeNull();
  });

  it("separates suggestion from applied, and pending from scheduled", () => {
    render(
      <TriagePage
        messages={[
          { id: "1", subject: "Lease", labelState: "suggestion" },
          { id: "2", subject: "Invoice", labelState: "applied" },
        ]}
      />,
    );
    expect(screen.getByText("Suggestion")).toBeTruthy();
    expect(screen.getByText("Applied")).toBeTruthy();
    render(
      <RemindersPage
        reminders={[
          { id: "r1", note: "Call", status: "pending" },
          { id: "r2", note: "Pay", status: "scheduled", scheduledFor: "2026-11-09T09:00:00.000Z" },
        ]}
      />,
    );
    expect(screen.getByText("Pending")).toBeTruthy();
    expect(screen.getByText("Scheduled")).toBeTruthy();
  });

  it("keeps a local draft unsaved until the provider id exists", () => {
    const { rerender } = render(
      <DraftPage provider="gmail" assistanceEnabled={false} providerDraftId={null} bodyConsentGranted={false} />,
    );
    expect(screen.getByText(UNSAVED_DRAFT_WARNING)).toBeTruthy();
    expect(screen.getByText(ASSISTANCE_OFF_COPY)).toBeTruthy();
    expect(screen.getByText(BODY_PROCESSING_CONSENT)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save in Gmail Drafts" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    rerender(
      <DraftPage provider="gmail" assistanceEnabled={false} providerDraftId="draft-1" bodyConsentGranted={true} />,
    );
    expect(screen.getByText("Saved in Gmail Drafts")).toBeTruthy();
  });

  it("shows the Gmail and Outlook scope explanations from the domain package", () => {
    render(<ConsentPage />);
    expect(screen.getByText(GMAIL_SCOPE_EXPLANATION)).toBeTruthy();
    expect(screen.getByText(OUTLOOK_SCOPE_EXPLANATION)).toBeTruthy();
  });
});
