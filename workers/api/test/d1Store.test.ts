import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createD1Store, type D1Like } from "../src/http/d1Store";

function sqliteD1(db: DatabaseSync): D1Like {
  return {
    prepare(sql: string) {
      return {
        bind(...values: unknown[]) {
          return {
            async all() {
              return { results: db.prepare(sql).all(...(values as never[])) as Record<string, unknown>[] };
            },
            async first() {
              return (db.prepare(sql).get(...(values as never[])) as Record<string, unknown> | undefined) ?? null;
            },
            async run() {
              db.prepare(sql).run(...(values as never[]));
              return { success: true };
            },
          };
        },
      };
    },
  } as D1Like;
}

describe("d1 store", () => {
  it("round-trips ciphertext and metadata without a body column", async () => {
    const db = new DatabaseSync(":memory:");
    db.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
    const store = createD1Store(sqliteD1(db) as D1Like);
    await store.ensureWorkspace("ws-a");
    await store.insertMailbox({
      id: "mb-a",
      workspaceId: "ws-a",
      provider: "gmail",
      emailAddress: "owner@example.com",
      connectionState: "connected",
      refreshTokenCiphertext: "cipher-text",
      scopes: "openid",
      historyCursor: null,
      deltaLink: null,
    });
    await store.upsertMessage({
      id: "mb-a:m1",
      workspaceId: "ws-a",
      mailboxId: "mb-a",
      providerMessageId: "m1",
      providerThreadId: "t1",
      fromAddress: "a@example.com",
      toAddresses: "owner@example.com",
      subject: "From the mailbox",
      internalDate: "2026-11-08T00:00:00.000Z",
      labelIds: ["INBOX"],
      size: 12,
      hasAttachments: false,
    });
    await store.insertDraft({
      id: "d1",
      workspaceId: "ws-a",
      mailboxId: "mb-a",
      providerDraftId: "draft-7",
      subject: "Hello",
      toAddresses: "client@example.com",
      idempotencyKey: "k1",
    });
    const mailbox = await store.getMailbox("mb-a");
    expect(mailbox?.refreshTokenCiphertext).toBe("cipher-text");
    expect((await store.listMessages("ws-a", "mb-a"))[0]?.subject).toBe("From the mailbox");
    expect((await store.findDraft("ws-a", "k1"))?.providerDraftId).toBe("draft-7");
    const sql = readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8").toLowerCase();
    expect(sql.includes("body")).toBe(false);
    mailbox!.refreshTokenCiphertext = null;
    mailbox!.connectionState = "not_connected";
    await store.updateMailbox(mailbox!);
    expect((await store.getMailbox("mb-a"))?.refreshTokenCiphertext).toBeNull();
  });
});
