import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("static build", () => {
  it("builds an index that does not name a JobCaptain host", () => {
    const webRoot = dirname(dirname(fileURLToPath(import.meta.url)));
    execSync("pnpm build", { cwd: webRoot, stdio: "inherit" });
    const html = readFileSync(join(webRoot, "dist/index.html"), "utf8");
    expect(html).toContain("EmailCaptain");
    expect(html.includes("hirerun.replit.app")).toBe(false);
    expect(html.includes("aqionlabs.ai")).toBe(false);
  });
});
