import { describe, expect, it } from "vitest";
import { API_ROUTES, assertNoSendRoute } from "../src/index";

describe("route list", () => {
  it("has no send route", () => {
    expect(() => assertNoSendRoute(API_ROUTES)).not.toThrow();
    expect(API_ROUTES.some((route) => route.path === "/api/mailboxes/:id/drafts")).toBe(true);
  });

  it("rejects a send path", () => {
    expect(() => assertNoSendRoute([{ method: "POST", path: "/api/messages/send" }])).toThrow(/send route/);
  });
});
