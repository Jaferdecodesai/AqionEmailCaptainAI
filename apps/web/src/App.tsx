import { useEffect, useState } from "react";
import { SIGN_IN_UNCONFIGURED_COPY } from "@emailcapain/domain";
import { loadWorkspace, postJson, unconfiguredWorkspace, type WorkspaceSnapshot } from "./api/client";
import { GraffitiEmblem } from "./brand/GraffitiEmblem";
import { BillingPage } from "./pages/BillingPage";
import { CleanupPage } from "./pages/CleanupPage";
import { ConsentPage } from "./pages/ConsentPage";
import { DraftPage } from "./pages/DraftPage";
import { MailboxesPage } from "./pages/MailboxesPage";
import { RemindersPage } from "./pages/RemindersPage";
import { RulesPage } from "./pages/RulesPage";
import { TriagePage } from "./pages/TriagePage";

const LINKS = [
  ["/", "Inbox"],
  ["/cleanup", "Cleanup"],
  ["/reminders", "Reminders"],
  ["/draft", "Draft"],
  ["/rules", "Rules"],
  ["/mailboxes", "Mailboxes"],
  ["/billing", "Billing"],
] as const;

function usePath(): [string, (next: string) => void] {
  const [path, setPath] = useState(() => (typeof window === "undefined" ? "/" : window.location.pathname));
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return [
    path,
    (next) => {
      window.history.pushState({}, "", next);
      setPath(next);
    },
  ];
}

export function App() {
  const [path, go] = usePath();
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(unconfiguredWorkspace());
  const [providerDraftId, setProviderDraftId] = useState<string | null>(null);
  const [consentGranted, setConsentGranted] = useState(false);
  const [category, setCategory] = useState("all");

  useEffect(() => {
    loadWorkspace(fetch)
      .then((next) => {
        setSnapshot(next);
        setConsentGranted(next.bodyConsentGranted);
      })
      .catch(() => setSnapshot(unconfiguredWorkspace()));
  }, []);

  const connected = snapshot.mailboxes.find(
    (mailbox) => mailbox.connectionState === "connected" && (mailbox.provider === "gmail" || mailbox.provider === "outlook"),
  );
  const provider = connected?.provider === "outlook" ? "outlook" : "gmail";
  const messages = category === "all" ? snapshot.messages : snapshot.messages.filter((message) => message.category === category);
  const nav = (href: string, label: string) => (
    <a
      key={href}
      href={href}
      aria-current={path === href ? "page" : undefined}
      onClick={(event) => {
        event.preventDefault();
        go(href);
      }}
    >
      {label}
    </a>
  );

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="/" onClick={(event) => { event.preventDefault(); go("/"); }}>
          <GraffitiEmblem size={28} />
          <span>EmailCaptain</span>
        </a>
        <nav className="nav" aria-label="Main">{LINKS.map(([href, label]) => nav(href, label))}</nav>
        <span className="muted mono"><span className="status-dot" /> {snapshot.authConfigured ? "Workspace" : "Sign-in required"}</span>
      </header>
      <main className="main">
        {path === "/" || path === "/mailboxes" ? (
          <>
            <p className="eyebrow">Workspace</p>
            <h1>Inbox</h1>
            {snapshot.authConfigured ? null : <p>{SIGN_IN_UNCONFIGURED_COPY}</p>}
            <p className="lede">Charging is off. Assistance is off. Nothing here is a connected mailbox until the provider says so.</p>
          </>
        ) : null}
        {path === "/billing" || path === "/" ? <BillingPage /> : null}
        {path === "/" || path === "/mailboxes" ? (
          <MailboxesPage
            oauthMode={snapshot.authConfigured ? snapshot.oauthMode : "unconfigured"}
            mailboxes={snapshot.mailboxes}
            onConnect={(next) => {
              void postJson(fetch, `/api/mailboxes/${next}/start`).then(async (response) => {
                if (!response.ok) return;
                const body = (await response.json()) as { authorizationUrl?: string };
                if (body.authorizationUrl) window.location.assign(body.authorizationUrl);
              });
            }}
            onDisconnect={(mailbox) => {
              if (!mailbox.id) return;
              void postJson(fetch, `/api/mailboxes/${mailbox.id}/disconnect`).then(() => loadWorkspace(fetch).then(setSnapshot));
            }}
          />
        ) : null}
        {path === "/" ? (
          <>
            <div className="chip-row" aria-label="Categories">
              {["all", "needs_reply", "important", "later", "newsletters", "notifications"].map((item) => (
                <button key={item} type="button" className="ghost" aria-pressed={category === item} onClick={() => setCategory(item)}>
                  {item === "all" ? "All" : item.replace("_", " ")}
                </button>
              ))}
            </div>
            <TriagePage
              messages={messages}
              onTrash={connected?.id ? (messageId) => void postJson(fetch, `/api/mailboxes/${connected.id}/messages/${messageId}/trash`) : undefined}
              onUndo={connected?.id ? (messageId) => void postJson(fetch, `/api/mailboxes/${connected.id}/messages/${messageId}/undo-trash`) : undefined}
              onArchive={connected?.id ? (messageId) => void postJson(fetch, `/api/mailboxes/${connected.id}/messages/${messageId}/archive`) : undefined}
              onSuggest={connected?.id ? (messageId) => void postJson(fetch, `/api/mailboxes/${connected.id}/messages/${messageId}/category`, {}) : undefined}
            />
          </>
        ) : null}
        {path === "/cleanup" ? <CleanupPage mailboxId={connected?.id} /> : null}
        {path === "/rules" ? <RulesPage mailboxId={connected?.id} /> : null}
        {path === "/reminders" ? (
          <RemindersPage
            reminders={snapshot.reminders}
            onCreate={
              snapshot.authConfigured
                ? (note) => {
                    void postJson(fetch, "/api/reminders", { mailboxId: connected?.id ?? "", providerMessageId: "", note }).then(() => loadWorkspace(fetch).then(setSnapshot));
                  }
                : undefined
            }
            onManualCancel={
              snapshot.authConfigured
                ? (id) => {
                    void fetch(`/api/reminders/${id}`, {
                      method: "PATCH",
                      credentials: "same-origin",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ status: "cancelled", mode: "manual" }),
                    }).then(() => loadWorkspace(fetch).then(setSnapshot));
                  }
                : undefined
            }
          />
        ) : null}
        {path === "/draft" || path === "/" ? (
          <DraftPage
            provider={provider}
            assistanceEnabled={false}
            providerDraftId={providerDraftId}
            bodyConsentGranted={consentGranted}
            onConsentChange={(accepted) => {
              if (!accepted) return;
              setConsentGranted(true);
              void postJson(fetch, "/api/consent", { accepted: true });
            }}
            onSave={connected?.id ? (text) => {
              void postJson(fetch, `/api/mailboxes/${connected.id}/drafts`, { from: connected.emailAddress, to: [connected.emailAddress], subject: "Draft", text }, { "idempotency-key": crypto.randomUUID() }).then(async (response) => {
                if (!response.ok) return;
                const body = (await response.json()) as { providerDraftId?: string };
                if (body.providerDraftId) setProviderDraftId(body.providerDraftId);
              });
            } : undefined}
          />
        ) : null}
        {path === "/" ? <ConsentPage /> : null}
      </main>
      <nav className="tabbar" aria-label="Mobile" aria-hidden="true">{LINKS.slice(0, 5).map(([href, label]) => nav(href, label))}</nav>
    </div>
  );
}
