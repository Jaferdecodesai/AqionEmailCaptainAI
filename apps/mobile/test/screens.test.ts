import { describe, expect, it } from "vitest";
import {
  ASSISTANCE_OFF_COPY,
  CHARGING_BANNER,
  HOSTINGER_DEFERRED_COPY,
  OAUTH_UNCONFIGURED_COPY,
  UNSAVED_DRAFT_WARNING,
} from "@emailcapain/domain";
import { billingLines, draftLines, mailboxLines, reminderLines } from "../src/screens/model";

describe("mobile screen model", () => {
  it("shows the charging banner and no pay action", () => {
    expect(billingLines()).toContain(CHARGING_BANNER);
    expect(billingLines().join(" ").toLowerCase()).not.toMatch(/pay now|subscribed/);
  });

  it("shows Hostinger IMAP and unconfigured OAuth without a connected claim", () => {
    const lines = mailboxLines({ oauthMode: "unconfigured", hostinger: "imap" });
    expect(lines).toContain(OAUTH_UNCONFIGURED_COPY);
    expect(lines.join(" ")).toContain("imap.hostinger.com");
    expect(lines).not.toContain("Connected");
    expect(lines).not.toContain(HOSTINGER_DEFERRED_COPY);
  });

  it("separates an unsaved draft from a provider draft and keeps assistance off", () => {
    expect(draftLines({ providerDraftId: null, assistanceEnabled: false })).toContain(UNSAVED_DRAFT_WARNING);
    expect(draftLines({ providerDraftId: null, assistanceEnabled: false })).toContain(ASSISTANCE_OFF_COPY);
    expect(draftLines({ providerDraftId: "draft-1", assistanceEnabled: false })).toContain(
      "Saved in the provider Drafts folder",
    );
    expect(draftLines({ providerDraftId: null, assistanceEnabled: false }).join(" ")).not.toMatch(/\bSend\b/);
  });

  it("separates pending and scheduled reminders", () => {
    expect(reminderLines([{ status: "pending" }, { status: "scheduled" }])).toEqual(["Pending", "Scheduled"]);
  });
});
