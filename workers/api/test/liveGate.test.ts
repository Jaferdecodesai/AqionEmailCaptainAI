import { describe, expect, it } from "vitest";
import { assertLiveGate } from "../src/live/gate";

describe("live gate", () => {
  it("skips unless both approval flags are 1", () => {
    expect(assertLiveGate({})).toEqual({ run: false, reason: "live provider tests skipped" });
    expect(assertLiveGate({ LIVE_PROVIDER_TESTS: "1" })).toEqual({ run: false, reason: "live provider tests skipped" });
    expect(assertLiveGate({ LIVE_PROVIDER_TESTS: "1", DISPOSABLE_MAILBOX_APPROVED: "1" })).toEqual({ run: true });
  });
});
