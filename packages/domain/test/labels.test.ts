import { describe, expect, it } from "vitest";
import { confirmLabel } from "../src/index";

describe("label confirmation", () => {
  it("moves suggestion to applied only when the customer confirms", () => {
    expect(confirmLabel("suggestion")).toBe("applied");
  });
});
