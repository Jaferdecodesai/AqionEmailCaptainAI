import { describe, expect, it } from "vitest";
import { classifyOutlookOAuthError } from "../src/index";

describe("outlook admin consent detection", () => {
  it("marks only admin-consent failures as admin consent", () => {
    expect(
      classifyOutlookOAuthError({
        error: "consent_required",
        errorDescription: "AADSTS65001: admin consent is required",
      }),
    ).toBe("admin_consent_required");
    expect(
      classifyOutlookOAuthError({
        error: "access_denied",
        errorDescription: "AADSTS90094 Admin consent",
      }),
    ).toBe("admin_consent_required");
  });

  it("does not treat a personal denial as organization approval or admin consent", () => {
    expect(
      classifyOutlookOAuthError({ error: "access_denied", errorDescription: "The user cancelled" }),
    ).toBe("not_connected");
    expect(
      classifyOutlookOAuthError({ error: "consent_required", errorDescription: "user must sign in" }),
    ).toBe("reconnect_required");
  });
});
