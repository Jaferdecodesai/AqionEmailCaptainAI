import { DurableObject, WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { assertIngestJob, type IngestJob } from "@emailcapain/domain";
import embeddedAssets from "./http/embedded-assets.json";
import { createApp, type AppEnv } from "./http/app";
import { dispatchRequest } from "./http/dispatch";
import { createD1Store, type D1Like } from "./http/d1Store";
import { createMemoryStore } from "./http/store";
import { createProviderExchanges } from "./oauth/exchange";
import type { EmbeddedAsset } from "./http/assets";

export interface Env extends AppEnv {
  DB?: D1Like;
  INGEST?: Queue<IngestJob>;
  MAILBOX_LOCK?: DurableObjectNamespace;
  SYNC_WORKFLOW?: Workflow;
  TOKEN_ENCRYPTION_KEY?: string;
  GMAIL_CLIENT_ID?: string;
  GMAIL_CLIENT_SECRET?: string;
  OUTLOOK_CLIENT_ID?: string;
  OUTLOOK_CLIENT_SECRET?: string;
  PUBLIC_APP_ORIGIN?: string;
}

export class MailboxLock extends DurableObject<Env> {
  async runExclusive<T>(mailboxId: string, task: () => Promise<T>): Promise<T> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const key = `cursor:${mailboxId}`;
      await this.ctx.storage.get(key);
      return task();
    });
  }
}

export class SyncWorkflow extends WorkflowEntrypoint<Env, IngestJob> {
  async run(event: WorkflowEvent<IngestJob>, step: WorkflowStep): Promise<void> {
    assertIngestJob(event.payload);
    await step.do("record notification", async () => ({
      provider: event.payload.provider,
      mailboxId: event.payload.mailboxId,
      notificationId: event.payload.notificationId,
    }));
  }
}

function workerEnv(env: Env): AppEnv {
  return {
    OAUTH_MODE: env.OAUTH_MODE ?? "unconfigured",
    AUTH_MODE: env.AUTH_MODE ?? "unconfigured",
    ENVIRONMENT: env.ENVIRONMENT ?? "preview",
    SELF_SERVE_CAP_CHANGES: env.SELF_SERVE_CAP_CHANGES ?? "false",
    AI_DRAFTS_ENABLED: env.AI_DRAFTS_ENABLED ?? "false",
    GMAIL_CLIENT_ID: env.GMAIL_CLIENT_ID,
    GMAIL_CLIENT_SECRET: env.GMAIL_CLIENT_SECRET,
    OUTLOOK_CLIENT_ID: env.OUTLOOK_CLIENT_ID,
    OUTLOOK_CLIENT_SECRET: env.OUTLOOK_CLIENT_SECRET,
    PUBLIC_APP_ORIGIN: env.PUBLIC_APP_ORIGIN,
  };
}

const rateHits = new Map<string, number[]>();

function tokenKey(value?: string): Uint8Array | undefined {
  if (!value) return undefined;
  try {
    const binary = atob(value);
    if (binary.length !== 32) return undefined;
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return undefined;
  }
}

const handler = {
  async fetch(request: Request, env: Env): Promise<Response> {
    return dispatchRequest(
      request,
      createApp({
        env: workerEnv(env),
        store: env.DB ? createD1Store(env.DB) : createMemoryStore(),
        fetchImpl: fetch,
        tokenKey: tokenKey(env.TOKEN_ENCRYPTION_KEY),
        rateHits,
        ...createProviderExchanges(env),
      }),
      embeddedAssets as Record<string, EmbeddedAsset>,
    );
  },
  async queue(batch: MessageBatch<IngestJob>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      assertIngestJob(message.body);
      if (env.SYNC_WORKFLOW) await env.SYNC_WORKFLOW.create({ params: message.body });
      message.ack();
    }
  },
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    if (!env.DB) return;
    await env.DB.prepare(
      "SELECT id, history_cursor FROM mailbox_accounts WHERE connection_state = ? LIMIT 20",
    )
      .bind("connected")
      .all();
  },
};

export default handler;

type Queue<T> = { send(message: T): Promise<void> };
type DurableObjectNamespace = { idFromName(name: string): unknown; get(id: unknown): unknown };
type Workflow = { create(options: { params: IngestJob }): Promise<unknown> };
type MessageBatch<T> = { messages: { body: T; ack(): void }[] };
type ScheduledController = { cron: string };