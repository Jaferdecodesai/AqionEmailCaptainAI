import { describe, expect, it } from "vitest";
import { createDevSession } from "../src/auth/session";

describe("session", () => {
  it("refuses dev sessions when the environment is production", () => {
    expect(() => createDevSession({ AUTH_MODE: "dev", ENVIRONMENT: "production" })).toThrow(/dev session/);
  });
});
