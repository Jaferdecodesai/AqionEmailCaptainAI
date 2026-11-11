import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRODUCT_NAME } from "@emailcapain/domain";
import { createApp } from "../src/http/app";
import { dispatchRequest } from "../src/http/dispatch";
import type { EmbeddedAsset } from "../src/http/assets";

const previewEnv = {
  OAUTH_MODE: "unconfigured",
  AUTH_MODE: "unconfigured",
  ENVIRONMENT: "preview",
  SELF_SERVE_CAP_CHANGES: "false",
  AI_DRAFTS_ENABLED: "false",
};

describe("embedded asset dispatch", () => {
  const assets = JSON.parse(
    readFileSync(new URL("../src/http/embedded-assets.json", import.meta.url), "utf8"),
  ) as Record<string, EmbeddedAsset>;
  const api = createApp({ env: previewEnv });

  async function get(path: string): Promise<Response> {
    return dispatchRequest(new Request(`https://emailcaptain.example${path}`), api, assets);
  }

  it("serves the page, script, and stylesheet with the right types", async () => {
    const page = await get("/");
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(page.headers.get("cache-control")).toBe("no-cache");
    const html = await page.text();
    expect(html).toContain("EmailCaptain");
    expect(html).not.toContain("hirerun");
    const scriptPath = [...html.matchAll(/src="([^"]+\.js)"/g)][0]?.[1];
    expect(scriptPath).toBeTruthy();
    const script = await get(scriptPath!);
    expect(script.status).toBe(200);
    expect(script.headers.get("content-type")).toContain("javascript");
    expect(script.headers.get("cache-control")).toContain("immutable");
    const cssPath = [...html.matchAll(/href="([^"]+\.css)"/g)][0]?.[1];
    if (cssPath) {
      const css = await get(cssPath);
      expect(css.headers.get("content-type")).toContain("text/css");
    }
  });

  it("keeps API routes on the Hono app instead of the HTML shell", async () => {
    const health = await get("/api/health");
    expect(health.status).toBe(200);
    expect(health.headers.get("content-type")).toContain("application/json");
    const body = (await health.json()) as { ok: boolean; product: string };
    expect(body).toEqual({ ok: true, product: PRODUCT_NAME });
    const missing = await get("/api/messages/send");
    expect(missing.status).toBe(404);
    expect(missing.headers.get("content-type")).toContain("application/json");
    const page = await get("/mailboxes");
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(await page.text()).toContain("<div id=\"root\">");
  });
});
