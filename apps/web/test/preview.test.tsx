import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHARGING_BANNER,
  HOSTINGER_DEFERRED_COPY,
  OAUTH_UNCONFIGURED_COPY,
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
    expect(await screen.findByText(SIGN_IN_UNCONFIGURED_COPY)).toBeTruthy();
    expect(screen.getByText("Illustrative preview · not a live mailbox")).toBeTruthy();
    expect(screen.queryByText(CHARGING_BANNER)).toBeNull();
    expect(screen.queryByText(OAUTH_UNCONFIGURED_COPY)).toBeNull();
    expect(screen.queryByRole("button", { name: "Connect Gmail" })).toBeNull();
    expect(screen.queryByText("Lease renewal")).toBeNull();
    fireEvent.click(screen.getAllByRole("link", { name: "Open workspace" })[0]);
    expect(screen.getByText("No messages in this workspace.")).toBeTruthy();
    expect(screen.queryByLabelText("Draft text")).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Mailboxes" }));
    expect(screen.getAllByText(OAUTH_UNCONFIGURED_COPY).length).toBeGreaterThan(0);
    expect(screen.getByText(HOSTINGER_DEFERRED_COPY)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Connect Gmail" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText("Connected")).toBeNull();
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
    fireEvent.click(screen.getByRole("button", { name: "Undo Trash" }));
    fireEvent.click(screen.getByRole("button", { name: "Write reply" }));
    fireEvent.click(screen.getByRole("button", { name: "Allow content processing" }));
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
});
