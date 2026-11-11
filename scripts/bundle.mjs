import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const embedded = spawnSync(process.execPath, ["scripts/embed-assets.mjs"], { stdio: "inherit" });
if (embedded.status !== 0) process.exit(embedded.status ?? 1);

const out = "dist/emailcaptain";
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/worker`, { recursive: true });
mkdirSync(`${out}/migrations`, { recursive: true });

await build({
  entryPoints: ["workers/api/src/index.ts"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  outfile: `${out}/worker/index.js`,
  external: ["cloudflare:workers", "cloudflare:sockets"],
  logLevel: "info",
});

cpSync("workers/api/migrations/0001_init.sql", `${out}/migrations/0001_init.sql`);
cpSync("wrangler.jsonc", `${out}/wrangler.jsonc`);

const worker = readFileSync(`${out}/worker/index.js`, "utf8");
if (/messages\/send|drafts\/send|sendMail/.test(worker)) {
  throw new Error("bundle contains a provider send call");
}
if (!worker.includes("EmailCaptain")) {
  throw new Error("bundle is missing the embedded page");
}
const gzipBytes = gzipSync(worker).byteLength;
if (gzipBytes > 3 * 1024 * 1024) {
  throw new Error(`gzipped worker is ${gzipBytes} bytes, over the 3 MiB Workers Free script limit`);
}
console.log(`gzipped worker ${gzipBytes} bytes`);

writeFileSync(
  `${out}/MANIFEST.json`,
  JSON.stringify(
    {
      product: "EmailCaptain",
      repository: "EmailCapainAI",
      deployed: false,
      replacesLiveScript: "emailcaptain",
      livePreviewUrl: "https://emailcaptain.aqionlabs.workers.dev",
      accountId: "80114e86d2b31e6086ffa21c0ecda3ec",
      workerName: "emailcaptain",
      main: "worker/index.js",
      assetDelivery: "embedded-in-worker-module",
      staticAssetsBinding: false,
      extraModules: ["cloudflare:workers"],
      migrations: ["migrations/0001_init.sql"],
      existingResources: {
        d1Name: "emailcaptain-db",
        d1Id: "224e6913-2725-46cc-bd79-83a66d1b7b6b",
        queueName: "emailcaptain-ingest",
        queueId: "18e13e30be654e38bc42ed914a118020",
        queueConsumer: { maxBatchSize: 10, maxRetries: 3 },
        mailboxLockClass: "MailboxLock",
        mailboxLockNamespaceId: "e3907757d30d4b25b35a66a808751173",
        durableObjectMigrationTag: "v1",
        durableObjectMigrationApplied: true,
        workflowName: "emailcaptain-sync",
        workflowClass: "SyncWorkflow",
        workflowRegistered: true,
        cron: "15 * * * *",
      },
      exportedClasses: ["MailboxLock", "SyncWorkflow"],
      workflowName: "emailcaptain-sync",
      durableObjectMigration: "v1",
      gzippedScriptBytes: gzipBytes,
      workersFreeScriptLimitBytes: 3145728,
      planUpgradeRequired: false,
      notes: [
        "The parent already deployed the previous embedded module at https://emailcaptain.aqionlabs.workers.dev. Upload this file over that same emailcaptain script.",
        "Do not create a second Worker, D1 database, queue, workflow, or Durable Object namespace. Do not rename MailboxLock or SyncWorkflow.",
        "SQLite migration tag v1 is already applied for namespace e3907757d30d4b25b35a66a808751173. Do not upload a new migration unless a new class is required, and then use the next tag only.",
        "D1 migration 0001 is already applied. Do not apply it again. Queue consumer batch 10 retries 3 and cron 15 * * * * stay as they are.",
        "Do not upload Workers Static Assets. The page is inside worker/index.js. No assets binding.",
        "AUTH_MODE, OAUTH_MODE, and AI_DRAFTS_ENABLED stay unconfigured. Do not add mailbox secrets.",
        "This archive is not deployed by the repository change. The live preview still serves the previous sample UI until the parent replaces the script.",
      ],
    },
    null,
    2,
  ),
);
