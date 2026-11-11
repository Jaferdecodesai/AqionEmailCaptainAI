import { describe, expect, it } from "vitest";
import { assertCanConnect, assertDocQuota, assignPlan, docsPerMailbox, mailboxCap, selectPlanIntent } from "../src/index";

describe("billing caps", () => {
  it("defaults the one-mailbox cap to 1 and the three-mailbox cap to 3", () => {
    expect(mailboxCap("one")).toBe(1);
    expect(mailboxCap("two")).toBe(2);
    expect(mailboxCap("three")).toBe(3);
    expect(docsPerMailbox("one")).toBe(10);
    expect(docsPerMailbox("two")).toBe(15);
    expect(docsPerMailbox("three")).toBe(20);
  });

  it("refuses a self-serve upgrade to three mailboxes while charging is off", () => {
    expect(selectPlanIntent({ requested: "three", selfServeCapChanges: false })).toEqual({
      error: "charging_disabled",
    });
    expect(selectPlanIntent({ requested: "two", selfServeCapChanges: false })).toEqual({
      error: "charging_disabled",
    });
  });

  it("assigns a higher plan only with the configured admin token and never charges", () => {
    expect(assignPlan({ requested: "two", adminToken: "present", configuredToken: null })).toEqual({
      error: "plan_assignment_unconfigured",
    });
    expect(assignPlan({ requested: "two", adminToken: null, configuredToken: "fixture" })).toEqual({
      error: "charging_disabled",
    });
    expect(assignPlan({ requested: "three", adminToken: "fixture", configuredToken: "fixture" })).toMatchObject({
      planIntent: "three",
      cap: 3,
      docsPerMailbox: 20,
      charged: false,
      billingStatus: "charging_disabled",
    });
  });

  it("stops a mailbox from creating another document after its monthly quota", () => {
    expect(assertDocQuota({ planIntent: "one", usedThisMonth: 10 })).toEqual({
      ok: false,
      reason: "doc_quota",
      limit: 10,
    });
    expect(assertDocQuota({ planIntent: "two", usedThisMonth: 14 })).toEqual({ ok: true });
  });

  it("allows cap 1 without charging and still reports the period as unconfirmed", () => {
    expect(selectPlanIntent({ requested: "one", selfServeCapChanges: false })).toEqual({
      planIntent: "one",
      billingStatus: "charging_disabled",
      billingPeriod: "unconfirmed",
      cap: 1,
      docsPerMailbox: 10,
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
