import { describe, expect, it } from "vitest";
import { assertCanConnect, mailboxCap, selectPlanIntent } from "../src/index";

describe("billing caps", () => {
  it("defaults the one-mailbox cap to 1 and the three-mailbox cap to 3", () => {
    expect(mailboxCap("one")).toBe(1);
    expect(mailboxCap("three")).toBe(3);
  });

  it("refuses a self-serve upgrade to three mailboxes while charging is off", () => {
    expect(selectPlanIntent({ requested: "three", selfServeCapChanges: false })).toEqual({
      error: "charging_disabled",
    });
  });

  it("allows cap 1 without charging and still reports the period as unconfirmed", () => {
    expect(selectPlanIntent({ requested: "one", selfServeCapChanges: false })).toEqual({
      planIntent: "one",
      billingStatus: "charging_disabled",
      billingPeriod: "unconfirmed",
      cap: 1,
    });
  });

  it("blocks the next mailbox when the cap is full", () => {
    expect(assertCanConnect({ cap: 1, connectedCount: 1 })).toEqual({
      ok: false,
      reason: "cap_reached",
    });
    expect(assertCanConnect({ cap: 1, connectedCount: 0 })).toEqual({ ok: true });
  });
});
