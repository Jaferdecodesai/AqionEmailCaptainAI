import { useEffect, useState } from "react";
import { SIGN_IN_UNCONFIGURED_COPY } from "@emailcapain/domain";
import { loadWorkspace, postJson, unconfiguredWorkspace, type MessageSnapshot, type WorkspaceSnapshot } from "./api/client";
import { GraffitiEmblem } from "./brand/GraffitiEmblem";
import { BillingPage } from "./pages/BillingPage";
import { CleanupPage } from "./pages/CleanupPage";
import { ConsentPage } from "./pages/ConsentPage";
import { DocumentPage, type SavedDocument } from "./pages/DocumentPage";
import { DrivePage } from "./pages/DrivePage";
import { DraftPage } from "./pages/DraftPage";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { MailboxesPage } from "./pages/MailboxesPage";
import { RemindersPage } from "./pages/RemindersPage";
import { RulesPage } from "./pages/RulesPage";

const WORKSPACE = [
  ["/inbox", "Inbox"],
  ["/cleanup", "Cleanup"],
  ["/reminders", "Reminders"],
  ["/drafts", "Drafts"],
  ["/documents", "Documents"],
  ["/drive", "Drive"],
  ["/rules", "Rules"],
  ["/mailboxes", "Mailboxes"],
  ["/settings", "Settings"],
  ["/login", "Sign in"],
] as const;

const CATEGORIES = ["all", "needs_reply", "important", "later", "newsletters", "notifications"] as const;
const CATEGORY_LABELS: Record<(typeof CATEGORIES)[number], string> = {
  all: "All",
  needs_reply: "Needs reply",
  important: "Important",
  later: "Later",
  newsletters: "Newsletters",
  notifications: "Notifications",
};

function usePath(): [string, (next: string) => void] {
  const [path, setPath] = useState(() => (typeof window === "undefined" ? "/" : window.location.pathname));
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return [path, (next) => { window.history.pushState({}, "", next); setPath(next); }];
}

export function App() {
  const [path, go] = usePath();
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(unconfiguredWorkspace());
  const [providerDraftId, setProviderDraftId] = useState<string | null>(null);
  const [draftOpenUrl, setDraftOpenUrl] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedDocuments, setSavedDocuments] = useState<{ filename: string }[]>([]);
  const [library, setLibrary] = useState<SavedDocument[]>([]);
  const [docUsage, setDocUsage] = useState<{ used: number; limit: number }>({ used: 0, limit: 10 });
  const [driveState, setDriveState] = useState<{ configured: boolean; connected: boolean; scope: string; error: string | null; files: { id: string; name: string; webViewLink: string | null }[] }>({
    configured: false,
    connected: false,
    scope: "https://www.googleapis.com/auth/drive.file",
    error: "Google Drive is not configured.",
    files: [],
  });
  const [pendingAttachment, setPendingAttachment] = useState<{ filename: string; contentType: string; base64: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState<string | null>(null);
  const [credentialBanner, setCredentialBanner] = useState<string | null>(null);
  const [consentGranted, setConsentGranted] = useState(false);
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (path === "/documents") {
      void fetch("/api/documents", { credentials: "same-origin" }).then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as { documents?: SavedDocument[]; used?: number; limit?: number };
        setLibrary(body.documents ?? []);
        setDocUsage({ used: body.used ?? 0, limit: body.limit ?? 10 });
      });
    }
    if (path === "/drive") {
      void fetch("/api/drive/sandbox", { credentials: "same-origin" }).then(async (response) => {
        const body = (await response.json().catch(() => ({}))) as {
          configured?: boolean;
          connected?: boolean;
          scope?: string;
          error?: string;
          files?: { id: string; name: string; webViewLink: string | null }[];
        };
        setDriveState({
          configured: body.configured === true,
          connected: body.connected === true,
          scope: body.scope ?? "https://www.googleapis.com/auth/drive.file",
          error: body.error ?? (response.ok ? null : "Google Drive is not configured."),
          files: body.files ?? [],
        });
      });
    }
  }, [path]);

  useEffect(() => {
    loadWorkspace(fetch)
      .then((next) => {
        setSnapshot(next);
        setConsentGranted(next.bodyConsentGranted);
        if (!next.authConfigured) return;
        void fetch("/api/notifications", { credentials: "same-origin" }).then(async (response) => {
          if (!response.ok) return;
          const body = (await response.json()) as { banners?: string[] };
          setCredentialBanner(body.banners?.[0] ?? null);
        });
      })
      .catch(() => setSnapshot(unconfiguredWorkspace()));
  }, []);

  const connected = snapshot.mailboxes.find(
    (mailbox) => mailbox.connectionState === "connected" && (mailbox.provider === "gmail" || mailbox.provider === "outlook"),
  );
  const provider = connected?.provider === "outlook" ? "outlook" : "gmail";
  const messages = category === "all" ? snapshot.messages : snapshot.messages.filter((message) => message.category === category);
  const selected = snapshot.messages.find((message) => message.id === selectedId) ?? null;
  const route = path === "/draft" ? "/drafts" : path === "/billing" ? "/settings" : path;

  async function runAction(path: string, done: string) {
    const response = await postJson(fetch, path);
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) {
      setActionError(body.error || "Provider request failed.");
      setActionNote(null);
      return;
    }
    setActionError(null);
    setActionNote(done);
    setSnapshot(await loadWorkspace(fetch));
  }
  const joinWaitlist = (email: string) => {
    void fetch("/api/waitlist", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
  };

  const link = (href: string, label: string) => (
    <a key={href} href={href} aria-current={route === href ? "page" : undefined} onClick={(event) => { event.preventDefault(); go(href); }}>
      {label}
    </a>
  );

  if (route === "/") {
    return <LandingPage signInConfigured={snapshot.authConfigured} onNavigate={go} onWaitlist={joinWaitlist} />;
  }

  return (
    <div className="app-shell">
      <header className="app-bar">
        <a className="brand" href="/" onClick={(event) => { event.preventDefault(); go("/"); }}>
          <GraffitiEmblem size={26} />
          <span>EmailCaptain AI</span>
        </a>
        <nav className="app-nav" aria-label="Workspace">{WORKSPACE.map(([href, label]) => link(href, label))}</nav>
      </header>
      {credentialBanner ? <p className="status-pill" role="alert">{credentialBanner}</p> : null}
      <div className={route === "/documents" ? "workspace doc-workspace" : "workspace"}>
        <aside className="side-card" aria-label="Accounts and categories">
          <p className="side-label">Accounts</p>
          {(["gmail", "outlook"] as const).map((providerName) => {
            const mailbox = snapshot.mailboxes.find((item) => item.provider === providerName);
            const linked = mailbox?.connectionState === "connected" && Boolean(mailbox.emailAddress);
            return (
              <a key={providerName} href="/mailboxes" onClick={(event) => { event.preventDefault(); go("/mailboxes"); }}>
                <span>{providerName === "gmail" ? "Gmail" : "Outlook"}</span>
                <span className="account-status"><i className={linked ? "status-dot on" : "status-dot"} /> {linked ? mailbox?.emailAddress : "Not connected"}</span>
              </a>
            );
          })}
          <p className="side-label">Categories</p>
          {CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={category === item}
              data-dim={connected ? undefined : "true"}
              title={connected ? undefined : "Connect a mailbox before this category can sort mail."}
              onClick={() => { setCategory(item); go("/inbox"); }}
            >
              {CATEGORY_LABELS[item]}
            </button>
          ))}
        </aside>
        <div>
          {route === "/inbox" ? (
            <InboxScreen
              messages={messages}
              selected={selected}
              onSelect={setSelectedId}
              onOpenDraft={() => go("/drafts")}
              syncNotice={snapshot.syncNotice}
              actionError={actionError}
              actionNote={actionNote}
              showConnect={!connected}
              onTrash={connected?.id ? (messageId) => void runAction(`/api/mailboxes/${connected.id}/messages/${messageId}/trash`, "Moved to Trash. Reason: you parked this message.") : undefined}
              onUndo={connected?.id ? (messageId) => void runAction(`/api/mailboxes/${connected.id}/messages/${messageId}/undo-trash`, "Brought back. Reason: you undid Trash.") : undefined}
              onArchive={connected?.id ? (messageId) => void runAction(`/api/mailboxes/${connected.id}/messages/${messageId}/archive`, "Archived. Reason: you chose Archive.") : undefined}
              onSuggest={connected?.id ? (messageId) => void runAction(`/api/mailboxes/${connected.id}/messages/${messageId}/category`, "Suggested a category. Reason: you asked for a suggestion.") : undefined}
              onConnect={() => go("/mailboxes")}
              onOpen={go}
            />
          ) : null}
          {route === "/cleanup" ? <CleanupPage mailboxId={connected?.id} /> : null}
          {route === "/rules" ? <RulesPage mailboxId={connected?.id} /> : null}
          {route === "/reminders" ? (
            <RemindersPage
              reminders={snapshot.reminders}
              onCreate={snapshot.authConfigured ? (note) => { void postJson(fetch, "/api/reminders", { mailboxId: connected?.id ?? "", providerMessageId: selected?.providerMessageId ?? "", note }).then(() => loadWorkspace(fetch).then(setSnapshot)); } : undefined}
              onManualCancel={snapshot.authConfigured ? (id) => { void fetch(`/api/reminders/${id}`, { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "cancelled", mode: "manual" }) }).then(() => loadWorkspace(fetch).then(setSnapshot)); } : undefined}
            />
          ) : null}
          {route === "/documents" ? (
            <DocumentPage
              documents={library}
              used={docUsage.used}
              limit={docUsage.limit}
              onCreate={(input) => {
                void postJson(fetch, "/api/documents", input).then(async (response) => {
                  const body = (await response.json().catch(() => ({}))) as { id?: string; filename?: string; contentType?: string; base64?: string; error?: string; message?: string; limit?: number };
                  if (!response.ok || !body.base64 || !body.filename || !body.contentType) {
                    setSaveError(body.message || body.error || "Document was not saved.");
                    setPendingAttachment(null);
                    return;
                  }
                  setPendingAttachment({ filename: body.filename, contentType: body.contentType, base64: body.base64 });
                  setSavedDocuments([{ filename: body.filename }]);
                  if (body.id) setLibrary((current) => [...current, { id: body.id!, title: input.title, kind: input.kind }]);
                  setDocUsage((current) => ({ ...current, used: current.used + 1 }));
                  setSaveError(null);
                });
              }}
              onOpen={async (id) => {
                const response = await fetch(`/api/documents/${id}`, { credentials: "same-origin" });
                if (!response.ok) return null;
                const body = (await response.json()) as { text?: string };
                return body.text ?? null;
              }}
              onUpdate={(input) => {
                void fetch(`/api/documents/${input.id}`, {
                  method: "PATCH",
                  credentials: "same-origin",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ title: input.title, text: input.text }),
                }).then(async (response) => {
                  const body = (await response.json().catch(() => ({}))) as { filename?: string; contentType?: string; base64?: string; error?: string };
                  if (!response.ok || !body.base64 || !body.filename || !body.contentType) {
                    setSaveError(body.error || "Document was not saved.");
                    return;
                  }
                  setPendingAttachment({ filename: body.filename, contentType: body.contentType, base64: body.base64 });
                  setSavedDocuments([{ filename: body.filename }]);
                  setSaveError(null);
                });
              }}
              onDownload={() => {
                if (!pendingAttachment) return;
                const bytes = Uint8Array.from(atob(pendingAttachment.base64), (char) => char.charCodeAt(0));
                const url = URL.createObjectURL(new Blob([bytes], { type: pendingAttachment.contentType }));
                const link = document.createElement("a");
                link.href = url;
                link.download = pendingAttachment.filename;
                link.click();
                URL.revokeObjectURL(url);
              }}
              onAttach={() => go("/drafts")}
              filename={savedDocuments[0]?.filename ?? null}
              error={saveError}
            />
          ) : null}
          {route === "/drive" ? (
            <DrivePage
              configured={driveState.configured}
              connected={driveState.connected}
              scope={driveState.scope}
              error={driveState.error}
              files={driveState.files}
              onCreate={(input) => {
                void postJson(fetch, "/api/drive/sandbox/files", input).then(async (response) => {
                  const body = (await response.json().catch(() => ({}))) as { id?: string; name?: string; webViewLink?: string | null; error?: string };
                  if (!response.ok || !body.id || !body.name) {
                    setDriveState((current) => ({ ...current, error: body.error || "Google Drive is not configured." }));
                    return;
                  }
                  setDriveState((current) => ({ ...current, error: null, files: [...current.files, { id: body.id!, name: body.name!, webViewLink: body.webViewLink ?? null }] }));
                });
              }}
              onOpen={(id) => {
                void fetch(`/api/drive/sandbox/files/${id}`, { credentials: "same-origin" }).then(async (response) => {
                  const body = (await response.json().catch(() => ({}))) as { webViewLink?: string | null; error?: string };
                  if (body.webViewLink) window.open(body.webViewLink, "_blank", "noopener");
                  else setDriveState((current) => ({ ...current, error: body.error || "Google Drive is not configured." }));
                });
              }}
            />
          ) : null}
          {route === "/drafts" ? (
            <>
              <DraftPage
                provider={provider}
                assistanceEnabled={false}
                providerDraftId={providerDraftId}
                openUrl={draftOpenUrl}
                saveError={saveError}
                savedDocuments={savedDocuments}
                bodyConsentGranted={consentGranted}
                initialTo={selected?.from ?? ""}
                initialSubject={selected ? `Re: ${selected.subject}` : ""}
                onConsentChange={(accepted) => {
                  if (!accepted) return;
                  setConsentGranted(true);
                  void postJson(fetch, "/api/consent", { accepted: true }).then(async (response) => {
                    if (!response.ok) setConsentGranted(false);
                  });
                }}
                onSave={connected?.id ? (draft) => {
                  const recipients = draft.to.split(/[,;]/).map((item) => item.trim()).filter(Boolean);
                  setSaveError(null);
                  void postJson(
                    fetch,
                    `/api/mailboxes/${connected.id}/drafts`,
                    {
                      from: connected.emailAddress,
                      to: recipients,
                      subject: draft.subject,
                      text: draft.text,
                      threadId: selected?.threadId,
                      inReplyTo: selected?.providerMessageId,
                      attachments: pendingAttachment ? [...draft.documents, pendingAttachment] : draft.documents,
                    },
                    { "idempotency-key": crypto.randomUUID() },
                  ).then(async (response) => {
                    const body = (await response.json().catch(() => ({}))) as {
                      providerDraftId?: string;
                      openUrl?: string | null;
                      documents?: { filename: string }[];
                      error?: string;
                    };
                    if (!response.ok || !body.providerDraftId) {
                      setProviderDraftId(null);
                      setDraftOpenUrl(null);
                      setSavedDocuments([]);
                      setSaveError(body.error || "Provider request failed.");
                      return;
                    }
                    setSaveError(null);
                    setProviderDraftId(body.providerDraftId);
                    setDraftOpenUrl(body.openUrl ?? null);
                    setSavedDocuments(body.documents ?? []);
                    setSnapshot(await loadWorkspace(fetch));
                  });
                } : undefined}
              />
              <section className="panel">
                <h2>Saved in the provider</h2>
                {snapshot.drafts.length === 0 ? <p className="muted">No provider drafts are recorded for this workspace.</p> : null}
                {snapshot.drafts.map((draft) => (
                  <p key={draft.id}>{draft.subject} · {draft.to} · {draft.providerDraftId}</p>
                ))}
                <p className="muted">Document files stay in the provider draft. This server does not keep them.</p>
              </section>
            </>
          ) : null}
          {route === "/mailboxes" ? (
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
              onImap={(input) => {
                void postJson(fetch, "/api/mailboxes/imap", input).then(() => loadWorkspace(fetch).then(setSnapshot));
              }}
              onWaitlist={joinWaitlist}
            />
          ) : null}
          {route === "/login" ? (
            <LoginPage
              onRegister={(input) => {
                void postJson(fetch, "/api/auth/register", input);
              }}
              onLogin={(input) => {
                void postJson(fetch, "/api/auth/login", input);
              }}
              onRegisterPasskey={(username) => {
                void postJson(fetch, "/api/auth/webauthn/options", { username, kind: "webauthn.create" }).then(async (response) => {
                  if (!response.ok || !navigator.credentials?.create) return;
                  const options = (await response.json()) as { challenge: string };
                  const credential = await navigator.credentials.create({
                    publicKey: {
                      challenge: Uint8Array.from(options.challenge, (char) => char.charCodeAt(0)),
                      rp: { name: "EmailCaptain AI" },
                      user: { id: Uint8Array.from(username, (char) => char.charCodeAt(0)), name: username, displayName: username },
                      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
                    },
                  });
                  if (!credential) return;
                  await postJson(fetch, "/api/auth/webauthn/finish", {
                    username,
                    kind: "webauthn.create",
                    credentialId: credential.id,
                    publicKey: "webauthn",
                    clientDataJson: JSON.stringify({ type: "webauthn.create", challenge: options.challenge }),
                  });
                });
              }}
              onPasskey={(username) => {
                void postJson(fetch, "/api/auth/webauthn/options", { username, kind: "webauthn.get" }).then(async (response) => {
                  if (!response.ok || !navigator.credentials?.get) return;
                  const options = (await response.json()) as { challenge: string };
                  const credential = await navigator.credentials.get({
                    publicKey: { challenge: Uint8Array.from(options.challenge, (char) => char.charCodeAt(0)) },
                  });
                  if (!credential) return;
                  await postJson(fetch, "/api/auth/webauthn/finish", {
                    username,
                    kind: "webauthn.get",
                    credentialId: credential.id,
                    clientDataJson: JSON.stringify({ type: "webauthn.get", challenge: options.challenge }),
                  });
                });
              }}
            />
          ) : null}
          {route === "/settings" ? (
            <>
              {snapshot.authConfigured ? null : <p className="status-pill"><i /> {SIGN_IN_UNCONFIGURED_COPY}</p>}
              <BillingPage />
              <ConsentPage />
            </>
          ) : null}
        </div>
      </div>
      <nav className="tabbar" aria-label="Mobile" aria-hidden="true">{WORKSPACE.slice(0, 5).map(([href, label]) => link(href, label))}</nav>
    </div>
  );
}

function InboxScreen(props: {
  messages: MessageSnapshot[];
  selected: MessageSnapshot | null;
  syncNotice: string | null;
  actionError: string | null;
  actionNote: string | null;
  showConnect: boolean;
  onSelect: (id: string) => void;
  onOpenDraft: () => void;
  onTrash?: (id: string) => void;
  onUndo?: (id: string) => void;
  onArchive?: (id: string) => void;
  onSuggest?: (id: string) => void;
  onConnect: () => void;
  onOpen: (path: string) => void;
}) {
  const messageId = props.selected ? props.selected.providerMessageId ?? props.selected.id : "";
  if (props.messages.length === 0 && props.showConnect) {
    return (
      <section className="empty-start pane" aria-label="Inbox">
        <h2 className="screen-title">Connect a mailbox to start</h2>
        <div className="workflow">
          <article className="flow-compact"><h3>Sorting</h3><p>Needs reply, Important, Later, Newsletters, Notifications.</p><button type="button" onClick={() => props.onOpen("/inbox")}>Open Inbox</button></article>
          <article className="flow-compact"><h3>Junk</h3><p>Park in Trash. Undo brings it back.</p><button type="button" onClick={() => props.onOpen("/cleanup")}>Open Cleanup</button></article>
          <article className="flow-compact"><h3>Replies</h3><p>Drafts wait in Gmail or Outlook.</p><button type="button" onClick={() => props.onOpen("/drafts")}>Open Drafts</button></article>
          <article className="flow-compact"><h3>Your rules</h3><p>You decide what gets suggested.</p><button type="button" onClick={() => props.onOpen("/rules")}>Open Rules</button></article>
        </div>
        <button type="button" className="btn btn-primary" onClick={props.onConnect}>Connect a mailbox</button>
      </section>
    );
  }
  return (
    <section className="inbox-panes pane" aria-label="Inbox">
      <div className="list">
        <h2 className="screen-title">Inbox</h2>
        {props.syncNotice ? <p role="alert">{props.syncNotice}</p> : null}
        {props.actionError ? <p role="alert">{props.actionError}</p> : null}
        {props.messages.length === 0 ? (
          <div className="empty">
            <p>No messages in this workspace.</p>
            {props.showConnect ? <button type="button" className="solid" onClick={props.onConnect}>Connect a mailbox</button> : null}
          </div>
        ) : (
          props.messages.map((message) => (
            <button key={message.id} type="button" className="mail-hit" aria-pressed={props.selected?.id === message.id} onClick={() => props.onSelect(message.id)}>
              <strong>{message.subject}</strong>
              <span>{message.from || (message.labelState === "applied" || message.categoryState === "applied" ? "Applied" : message.labelState === "suggestion" || message.categoryState === "suggestion" ? "Suggestion" : "Header")}</span>
            </button>
          ))
        )}
      </div>
      <div className="detail">
        {props.selected ? (
          <>
            <p className="eyebrow">Message</p>
            <h2>{props.selected.subject}</h2>
            <p className="muted">{props.selected.from || "Header only"}</p>
            <p className="muted">{props.selected.labelState === "applied" ? "Applied" : "Suggestion"}</p>
            <p>{props.actionNote ?? "No action yet. Reason: you have not parked this message or opened a draft."}</p>
            <div className="detail-actions">
              {props.onSuggest ? <button type="button" onClick={() => props.onSuggest?.(messageId)}>Suggest category</button> : null}
              {props.onArchive ? <button type="button" onClick={() => props.onArchive?.(messageId)}>Archive</button> : null}
              {props.onTrash ? <button type="button" onClick={() => props.onTrash?.(messageId)}>Move to Trash</button> : null}
              {props.onUndo ? <button type="button" onClick={() => props.onUndo?.(messageId)}>Undo</button> : null}
              <button type="button" className="solid" onClick={props.onOpenDraft}>Open draft</button>
            </div>
          </>
        ) : (
          <div className="empty">
            <h2>Nothing selected</h2>
            <p className="muted">Choose a message to see its headers. The reply editor opens only after you choose Write reply.</p>
          </div>
        )}
      </div>
    </section>
  );
}
