import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("wrangler config", () => {
  const text = readFileSync(new URL("../../../wrangler.jsonc", import.meta.url), "utf8");

  it("names new free-tier resources and does not point at the JobCaptain zone", () => {
    expect(text).toContain('"database_name": "emailcaptain-db"');
    expect(text).toContain('"database_id": "224e6913-2725-46cc-bd79-83a66d1b7b6b"');
    expect(text).toContain('"queue": "emailcaptain-ingest"');
    expect(text.includes('"assets"')).toBe(false);
    expect(text).toContain('"class_name": "MailboxLock"');
    expect(text).toContain('"class_name": "SyncWorkflow"');
    expect(text).toContain('"name": "emailcaptain-sync"');
    expect(text).toContain('"tag": "v1"');
    expect(text).toContain('"new_sqlite_classes": ["MailboxLock"]');
    expect(text).toContain("e3907757d30d4b25b35a66a808751173");
    expect(text.includes('"tag": "v2"')).toBe(false);
    expect(text).toContain('"account_id": "80114e86d2b31e6086ffa21c0ecda3ec"');
    expect(text.includes("aqionlabs.ai")).toBe(false);
    expect(text.includes("hirerun")).toBe(false);
  });
});
