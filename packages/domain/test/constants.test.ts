import { describe, expect, it } from "vitest";
import {
  BILLING_PERIOD,
  BILLING_STATUS,
  GITHUB_REPOSITORY_NAME,
  GMAIL_MAIL_SCOPE,
  OUTLOOK_SCOPES,
  PLAN_PRICES_AED,
  PRODUCT_NAME,
} from "../src/index";

describe("product constants", () => {
  it("keeps the approved names and prices", () => {
    expect(PRODUCT_NAME).toBe("EmailCaptain AI");
    expect(GITHUB_REPOSITORY_NAME).toBe("EmailCapainAI");
    expect(PLAN_PRICES_AED).toEqual({ one: 50, two: 100, three: 150 });
    expect(BILLING_PERIOD).toBe("unconfirmed");
    expect(BILLING_STATUS).toBe("charging_disabled");
  });

  it("requests gmail.modify and never Mail.Send", () => {
    expect(GMAIL_MAIL_SCOPE).toBe("https://www.googleapis.com/auth/gmail.modify");
    expect(OUTLOOK_SCOPES).toEqual(["offline_access", "User.Read", "Mail.ReadWrite"]);
    expect(OUTLOOK_SCOPES.join(" ")).not.toMatch(/Mail\.Send/);
  });
});
