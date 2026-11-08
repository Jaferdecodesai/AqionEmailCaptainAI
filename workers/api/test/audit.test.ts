import { describe, expect, it } from "vitest";
import { writeAudit } from "../src/audit/log";

describe("audit redaction", () => {
  it("drops tokens and message bodies", () => {
    const lines: string[] = [];
    writeAudit((line) => lines.push(line), {
      workspaceId: "ws",
      action: "draft_saved",
      result: "ok",
      body: "secret body",
      refreshToken: "refresh-token-value",
    });
    expect(lines.join("\n")).not.toContain("secret body");
    expect(lines.join("\n")).not.toContain("refresh-token-value");
    expect(lines.join("\n")).toContain("draft_saved");
  });
});
