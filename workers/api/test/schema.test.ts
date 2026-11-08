import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("d1 schema", () => {
  const sql = readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8").toLowerCase();

  it("stores ciphertext and metadata, not bodies", () => {
    expect(sql).toContain("refresh_token_ciphertext");
    expect(sql).not.toContain("refresh_token ");
    for (const forbidden of ["body", "snippet", "attachment_bytes", "raw_mime"]) {
      expect(sql.includes(forbidden)).toBe(false);
    }
    expect(sql).toContain("provider_draft_id text not null");
    expect(sql).toContain("check (location = 'provider')");
  });
});
