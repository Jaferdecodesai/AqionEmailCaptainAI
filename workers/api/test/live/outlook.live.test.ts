import { describe, it } from "vitest";
import { assertLiveGate } from "../../src/live/gate";

const gate = assertLiveGate(process.env);
if (!gate.run) {
  console.log(gate.reason);
  describe("outlook live", () => {
    it("stays closed without disposable mailbox approval", () => {
      // No socket. Approval is absent.
    });
  });
} else if (!process.env.OUTLOOK_REFRESH_TOKEN) {
  throw new Error("disposable mailbox credentials are not in the repo");
}
