import { Hono } from "hono";
import {
  API_ROUTES,
  ASSISTANCE_OFF_COPY,
  CHARGING_BANNER,
  PRODUCT_NAME,
  SIGN_IN_UNCONFIGURED_COPY,
  assertNoSendRoute,
  selectPlanIntent,
} from "@emailcapain/domain";
import type { FetchLike } from "../providers/guard";
import type { AppEnv } from "./env";
import { createMemoryStore, type WorkspaceStore } from "./store";
import { registerWorkspaceRoutes, type ExchangeCode, type ExchangeRefresh } from "./workspaceRoutes";
import type { IngestJob } from "@emailcapain/domain";

export type { AppEnv } from "./env";

export type MailboxRow = { id: string; workspaceId: string };

export function createApp(input: {
  env: AppEnv;
  sessionWorkspaceId?: string;
  mailboxes?: MailboxRow[];
  store?: WorkspaceStore;
  fetchImpl?: FetchLike;
  tokenKey?: Uint8Array;
  now?: () => string;
  exchangeCode?: ExchangeCode;
  exchangeRefresh?: ExchangeRefresh;
  verifyGmailHook?: (request: Request) => Promise<boolean> | boolean;
  verifyOutlookHook?: (request: Request) => Promise<boolean> | boolean;
  ingest?: { send(job: IngestJob): Promise<void> };
  rateHits?: Map<string, number[]>;
}): Hono {
  assertNoSendRoute(API_ROUTES);
  const app = new Hono();
  const fetchImpl = input.fetchImpl ?? ((url: string, init?: RequestInit) => fetch(url, init));
  registerWorkspaceRoutes(app, {
    env: input.env,
    sessionWorkspaceId: input.sessionWorkspaceId,
    mailboxes: input.mailboxes,
    store: input.store ?? createMemoryStore(),
    fetchImpl,
    tokenKey: input.tokenKey,
    now: input.now ?? (() => new Date().toISOString()),
    exchangeCode: input.exchangeCode,
    exchangeRefresh: input.exchangeRefresh,
    verifyGmailHook: input.verifyGmailHook,
    verifyOutlookHook: input.verifyOutlookHook,
    ingest: input.ingest,
    rateHits: input.rateHits,
  });
  app.get("/api/health", (c) => c.json({ ok: true, product: PRODUCT_NAME }));
  app.get("/api/session", (c) => {
    if (input.env.AUTH_MODE !== "dev" || input.env.ENVIRONMENT === "production") {
      return c.json({ error: SIGN_IN_UNCONFIGURED_COPY }, 409);
    }
    const workspaceId = input.sessionWorkspaceId ?? "dev-workspace";
    c.header("set-cookie", `ec_session=${workspaceId}; HttpOnly; Path=/; SameSite=Lax`);
    return c.json({ workspaceId, auth: "dev" });
  });
  app.get("/api/billing", (c) =>
    c.json({
      banner: CHARGING_BANNER,
      billingStatus: "charging_disabled",
      billingPeriod: "unconfirmed",
      pricesAed: { one: 50, two: 100, three: 150 },
      docsPerMailbox: { one: 10, two: 15, three: 20 },
      charged: false,
    }),
  );
  app.post("/api/billing/plan-intent", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { requested?: "one" | "two" | "three" };
    const requested = body.requested === "two" || body.requested === "three" ? body.requested : "one";
    const result = selectPlanIntent({
      requested,
      selfServeCapChanges: input.env.SELF_SERVE_CAP_CHANGES === "true",
    });
    if ("error" in result) return c.json({ error: "charging_disabled", charged: false }, 409);
    return c.json({ ...result, charged: false });
  });
  app.post("/api/assist", (c) => {
    if (input.env.AI_DRAFTS_ENABLED !== "true") return c.json({ error: ASSISTANCE_OFF_COPY }, 409);
    return c.json({ error: "Model credentials are not configured." }, 409);
  });
  app.notFound((c) => c.json({ error: "Not found" }, 404));
  return app;
}
