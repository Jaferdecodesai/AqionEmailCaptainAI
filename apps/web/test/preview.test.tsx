import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHARGING_BANNER,
  PREVIEW_CONNECT_BANNER,
  SIGN_IN_UNCONFIGURED_COPY,
} from "@emailcapain/domain";
import { App } from "../src/App";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  window.history.pushState({}, "", "/");
  cleanup();
  vi.unstubAllGlobals();
});

describe("api-backed preview", () => {
  it("keeps the landing, inbox, and mailbox setup on separate screens", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const path = String(url);
        if (path.endsWith("/api/session")) return json({ error: SIGN_IN_UNCONFIGURED_COPY }, 409);
        if (path.endsWith("/api/billing")) return json({ banner: CHARGING_BANNER, charged: false, billingPeriod: "unconfirmed" });
        return json({ error: SIGN_IN_UNCONFIGURED_COPY }, 409);
      }),
    );
    render(<App />);
    expect((await screen.findAllByText(PREVIEW_CONNECT_BANNER)).length).toBeGreaterThan(0);
    expect(screen.getByText("Sample data · not a live mailbox")).toBeTruthy();
    expect(screen.queryByText(CHARGING_BANNER)).toBeNull();
    expect(screen.queryByRole("button", { name: "Connect Gmail" })).toBeNull();
    expect(screen.queryByText("Lease renewal")).toBeNull();
    fireEvent.click(screen.getAllByRole("link", { name: "Open workspace" })[0]);
    expect(screen.getByText("Connect a mailbox to start")).toBeTruthy();
    expect(screen.getAllByText("Not connected").length).toBeGreaterThan(0);
    expect(screen.queryByLabelText("Draft text")).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Mailboxes" }));
    expect(screen.getAllByText(PREVIEW_CONNECT_BANNER).length).toBeGreaterThan(0);
    expect(screen.getByText(/imap\.hostinger\.com port 993 with TLS/)).toBeTruthy();
    expect(screen.queryByText("Coming later")).toBeNull();
    expect(screen.queryByRole("button", { name: "Connect Gmail" })).toBeNull();
    expect(screen.queryByText(/^Connected as/)).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    expect(screen.getByText(CHARGING_BANNER)).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Reminders" }));
    expect(screen.getByText("No reminders yet.")).toBeTruthy();
  });

  it("renders provider rows from the api and posts trash, undo, and draft saves", async () => {
    const calls: { method: string; path: string; body: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url);
        calls.push({ method: init?.method ?? "GET", path, body: String(init?.body ?? "") });
        if (path.endsWith("/api/session")) return json({ workspaceId: "ws", auth: "dev" });
        if (path.endsWith("/api/billing")) return json({ banner: CHARGING_BANNER, charged: false, billingPeriod: "unconfirmed" });
        if (path.endsWith("/api/mailboxes") && (init?.method ?? "GET") === "GET") {
          return json({
            oauthMode: "configured",
            mailboxes: [
              { id: "mb", provider: "gmail", connectionState: "connected", emailAddress: "owner@example.com" },
              { id: "host", provider: "hostinger", connectionState: "deferred", emailAddress: "" },
            ],
          });
        }
        if (path.endsWith("/api/reminders") && (init?.method ?? "GET") === "GET") return json({ reminders: [] });
        if (path.endsWith("/api/consent") && (init?.method ?? "GET") === "GET") return json({ granted: false });
        if (path.endsWith("/api/consent")) return json({ granted: true });
        if (path.endsWith("/messages")) {
          return json({
            messages: [{ id: "m1", providerMessageId: "m1", subject: "From the mailbox", labelState: "suggestion" }],
          });
        }
        if (path.endsWith("/trash")) return json({ action: "move_to_trash" });
        if (path.endsWith("/undo-trash")) return json({ action: "undo_trash" });
        if (path.endsWith("/drafts") && init?.method === "POST") return json({ providerDraftId: "draft-7", location: "provider" });
        if (path.endsWith("/disconnect")) return json({ connectionState: "not_connected" });
        return json({ error: "missing" }, 404);
      }),
    );
    render(<App />);
    fireEvent.click(screen.getAllByRole("link", { name: "Open workspace" })[0]);
    expect(await screen.findByText("From the mailbox")).toBeTruthy();
    expect(screen.queryByLabelText("Draft text")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /From the mailbox/ }));
    fireEvent.click(screen.getByRole("button", { name: "Move to Trash" }));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    fireEvent.click(screen.getByRole("button", { name: "Open draft" }));
    fireEvent.click(screen.getByRole("button", { name: "Allow content processing" }));
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "sender@example.com" } });
    fireEvent.change(screen.getByLabelText("Draft text"), { target: { value: "Please review" } });
    fireEvent.click(screen.getByRole("button", { name: "Save in Gmail Drafts" }));
    expect(await screen.findByText("Saved in Gmail Drafts")).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Mailboxes" }));
    expect(screen.getAllByText("owner@example.com").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "POST" && call.path.endsWith("/trash"))).toBe(true);
      expect(calls.some((call) => call.method === "POST" && call.path.endsWith("/undo-trash"))).toBe(true);
      expect(calls.some((call) => call.method === "POST" && call.path.endsWith("/drafts") && call.body.includes("Please review"))).toBe(true);
      expect(calls.some((call) => call.method === "POST" && call.path.endsWith("/disconnect"))).toBe(true);
    });
    expect(calls.some((call) => /\/send/i.test(call.path))).toBe(false);
  });

  it("addresses a reply to the sender and posts the attached document", async () => {
    const calls: { method: string; path: string; body: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url);
        calls.push({ method: init?.method ?? "GET", path, body: String(init?.body ?? "") });
        if (path.endsWith("/api/session")) return json({ workspaceId: "ws", auth: "dev" });
        if (path.endsWith("/api/mailboxes") && (init?.method ?? "GET") === "GET") {
          return json({
            oauthMode: "configured",
            mailboxes: [{ id: "mb", provider: "gmail", connectionState: "connected", emailAddress: "owner@example.com" }],
          });
        }
        if (path.endsWith("/api/reminders") && (init?.method ?? "GET") === "GET") return json({ reminders: [] });
        if (path.endsWith("/api/consent") && (init?.method ?? "GET") === "GET") return json({ granted: true });
        if (path.endsWith("/messages")) {
          return json({
            sync: "ok",
            messages: [{ id: "m1", providerMessageId: "m1", threadId: "t1", subject: "Invoice", from: "sender@example.com", labelState: null }],
          });
        }
        if (path.endsWith("/drafts") && (init?.method ?? "GET") === "GET") return json({ drafts: [] });
        if (path.endsWith("/drafts") && init?.method === "POST") {
          return json({ providerDraftId: "draft-9", location: "provider", openUrl: "https://mail.google.com/mail/u/0/#drafts", documents: [{ filename: "brief.pdf", contentType: "application/pdf" }] });
        }
        return json({ error: "missing" }, 404);
      }),
    );
    render(<App />);
    fireEvent.click(screen.getAllByRole("link", { name: "Open workspace" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: /Invoice/ }));
    fireEvent.click(screen.getByRole("button", { name: "Open draft" }));
    expect((screen.getByLabelText("To") as HTMLInputElement).value).toBe("sender@example.com");
    const file = new File(["brief"], "brief.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Attach a document"), { target: { files: [file] } });
    fireEvent.change(screen.getByLabelText("Draft text"), { target: { value: "See the brief" } });
    fireEvent.click(screen.getByRole("button", { name: "Save in Gmail Drafts" }));
    expect(await screen.findByText("Saved in Gmail Drafts")).toBeTruthy();
    expect(screen.getAllByText("brief.pdf").length).toBeGreaterThan(0);
    expect(screen.getByText("draft-9")).toBeTruthy();
    await waitFor(() => {
      const saved = calls.find((call) => call.method === "POST" && call.path.endsWith("/drafts"));
      const body = JSON.parse(saved?.body ?? "{}") as { from?: string; to?: string[]; text?: string; threadId?: string; attachments?: { filename: string }[] };
      expect(body.from).toBe("owner@example.com");
      expect(body.to).toEqual(["sender@example.com"]);
      expect(body.text).toBe("See the brief");
      expect(body.threadId).toBe("t1");
      expect(body.attachments?.[0]?.filename).toBe("brief.pdf");
    });
  });

  it("shows a provider failure instead of a saved draft", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const path = String(url);
        if (path.endsWith("/api/session")) return json({ workspaceId: "ws", auth: "dev" });
        if (path.endsWith("/api/mailboxes") && (init?.method ?? "GET") === "GET") {
          return json({ oauthMode: "configured", mailboxes: [{ id: "mb", provider: "gmail", connectionState: "connected", emailAddress: "owner@example.com" }] });
        }
        if (path.endsWith("/api/reminders")) return json({ reminders: [] });
        if (path.endsWith("/api/consent") && (init?.method ?? "GET") === "GET") return json({ granted: true });
        if (path.endsWith("/messages")) return json({ messages: [] });
        if (path.endsWith("/drafts") && (init?.method ?? "GET") === "GET") return json({ drafts: [] });
        if (path.endsWith("/drafts")) return json({ error: "Provider request failed." }, 502);
        return json({ error: "missing" }, 404);
      }),
    );
    window.history.pushState({}, "", "/drafts");
    render(<App />);
    fireEvent.change(await screen.findByLabelText("To"), { target: { value: "sender@example.com" } });
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Hello" } });
    fireEvent.change(screen.getByLabelText("Draft text"), { target: { value: "Not saved" } });
    fireEvent.click(screen.getByRole("button", { name: "Save in Gmail Drafts" }));
    expect(await screen.findByText("Provider request failed.")).toBeTruthy();
    expect(screen.queryByText("Saved in Gmail Drafts")).toBeNull();
  });
});
