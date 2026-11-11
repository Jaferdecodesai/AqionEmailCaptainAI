import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("expo config", () => {
  const appJson = join(dirname(fileURLToPath(import.meta.url)), "../app.json");
  const config = JSON.parse(readFileSync(appJson, "utf8")).expo;

  it("uses a new package id and blocks extra permissions", () => {
    expect(config.name).toBe("EmailCaptain AI");
    expect(config.android.package).toBe("ai.aqionlabs.emailcaptain");
    expect(config.android.package).not.toBe("ai.aqionlabs.jobcaptain");
    expect(config.android.allowBackup).toBe(false);
    expect(config.android.blockedPermissions).toEqual([
      "android.permission.ACCESS_COARSE_LOCATION",
      "android.permission.ACCESS_FINE_LOCATION",
      "android.permission.ACCESS_BACKGROUND_LOCATION",
      "android.permission.CAMERA",
      "android.permission.RECORD_AUDIO",
      "android.permission.READ_CONTACTS",
      "android.permission.SYSTEM_ALERT_WINDOW",
    ]);
  });
});
