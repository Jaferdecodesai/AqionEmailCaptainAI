import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function source(dir: string): string {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return source(path);
    return entry.name.endsWith(".ts") || entry.name.endsWith(".tsx") ? [readFileSync(path, "utf8")] : [];
  }).join("\n");
}

describe("browser storage", () => {
  it("does not write mailbox secrets to localStorage", () => {
    const text = source(join(import.meta.dirname, "../src"));
    expect(text).not.toContain("localStorage");
    expect(text).not.toContain("sessionStorage");
  });
});
