import { useState } from "react";
import { ADMIN_CONSENT_COPY, IMAP_PRESETS, PREVIEW_CONNECT_BANNER, type ImapProviderId } from "@emailcapain/domain";

export type MailboxView = {
  id?: string;
  provider: "gmail" | "outlook" | "hostinger" | ImapProviderId;
  connectionState: string;
  emailAddress: string;
};

const NAMES: Record<string, string> = {
  gmail: "Gmail",
  outlook: "Outlook",
  yahoo: "Yahoo",
  hostinger: "Hostinger",
  icloud: "iCloud",
  zoho: "Zoho",
  aol: "AOL",
  imap: "IMAP",
};

function nameOf(provider: string): string {
  return NAMES[provider] ?? provider;
}

function Tick() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="9" fill="#673DE6" fillOpacity="0.14" />
      <path d="M5.5 9.2l2.3 2.3 4.7-4.9" stroke="#673DE6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function MailboxesPage(props: {
  oauthMode: string;
  mailboxes: MailboxView[];
  onConnect?: (provider: "gmail" | "outlook") => void;
  onDisconnect?: (mailbox: MailboxView) => void;
  onImap?: (input: { provider: ImapProviderId; emailAddress: string; appPassword: string; host?: string }) => void;
  onWaitlist?: (email: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [queued, setQueued] = useState(false);
  const oauthReady = props.oauthMode === "configured";
  const listed = props.mailboxes.filter((mailbox) => mailbox.provider === "gmail" || mailbox.provider === "outlook");
  const slots = listed.length > 0 ? listed : [
    { provider: "gmail" as const, connectionState: "unconfigured", emailAddress: "" },
    { provider: "outlook" as const, connectionState: "unconfigured", emailAddress: "" },
  ];
  return (
    <section>
      <h2 className="screen-title">Mailboxes</h2>
      <p className="preview-banner" role="status"><i className="dot" />{PREVIEW_CONNECT_BANNER}</p>
      <div className="oauth-grid">
        {slots.map((mailbox) => {
          const connected = mailbox.connectionState === "connected" && Boolean(mailbox.emailAddress);
          return (
            <article className="card oauth-card" key={`${mailbox.provider}-${mailbox.id ?? "slot"}`}>
              <div className="card-head">
                <ProviderMark provider={mailbox.provider} />
                <div>
                  <h3 className="h3">{nameOf(mailbox.provider)}</h3>
                  <p className="account-status"><i className={connected ? "status-dot on" : "status-dot"} />{connected ? `Connected as ${mailbox.emailAddress}` : "Not connected"}</p>
                </div>
              </div>
              <p className="body">{mailbox.provider === "gmail" ? "Reads headers, changes labels and Trash, and saves drafts." : "Reads headers, changes mail and Trash, and saves drafts."}</p>
              <ul className="perm">
                <li><Tick /><span>Can read: headers</span></li>
                <li><Tick /><span>Can change: labels, Trash (undoable), Drafts</span></li>
                <li><Tick /><span>Never sends</span></li>
              </ul>
              {mailbox.provider === "gmail" ? <p className="small">Google's consent screen can still mention sending, because Google has no drafts-only permission.</p> : null}
              {mailbox.connectionState === "admin_consent_required" ? <p className="small">{ADMIN_CONSENT_COPY}</p> : null}
              <div className="spacer" />
              {connected ? (
                <button type="button" className="btn btn-secondary full" onClick={() => props.onDisconnect?.(mailbox)}>Disconnect</button>
              ) : oauthReady ? (
                <button type="button" className="btn btn-primary full" onClick={() => props.onConnect?.(mailbox.provider as "gmail" | "outlook")}>
                  Connect {nameOf(mailbox.provider)}
                </button>
              ) : (
                <a className="btn btn-primary full" href="#mailbox-waitlist">Join the waitlist</a>
              )}
            </article>
          );
        })}
      </div>
      <h2 className="section-label">App password</h2>
      <p className="body">Yahoo, iCloud, Zoho, AOL, and other IMAP mailboxes use an app password. It is sent once and is not kept in this browser.</p>
      <div className="imap-grid">
        {(Object.keys(IMAP_PRESETS) as ImapProviderId[]).map((provider) => (
          <ImapForm key={provider} provider={provider} onImap={props.onImap} />
        ))}
      </div>
      <form
        id="mailbox-waitlist"
        className="night waitlist"
        onSubmit={(event) => {
          event.preventDefault();
          if (!email.includes("@")) return;
          props.onWaitlist?.(email);
          setQueued(true);
          setEmail("");
        }}
      >
        <p className="eyebrow">Waitlist</p>
        <h3 className="h3">Join the waitlist</h3>
        <label className="field">
          <span className="label">Email for the waitlist</span>
          <span className="waitlist-row">
            <input aria-label="Mailbox waitlist email" type="email" autoComplete="email" placeholder="you@company.com" value={email} onChange={(event) => setEmail(event.target.value)} />
            <button className="btn btn-primary" type="submit">Join the waitlist</button>
          </span>
        </label>
        {queued ? <p role="status">You are on the waitlist. No email was sent.</p> : null}
      </form>
    </section>
  );
}

function ProviderMark(props: { provider: string }) {
  return (
    <svg className="provider-mark" viewBox="0 0 40 40" aria-hidden="true">
      {props.provider === "gmail" ? (
        <path d="M8 12h24v16H8z M8 12l12 9 12-9" fill="none" stroke="#fff" strokeWidth="2" />
      ) : props.provider === "outlook" ? (
        <path d="M8 14h14v12H8z M22 16h10v10H22" fill="none" stroke="#fff" strokeWidth="2" />
      ) : (
        <circle cx="20" cy="20" r="7" fill="none" stroke="#fff" strokeWidth="2" />
      )}
    </svg>
  );
}

function ImapForm(props: {
  provider: ImapProviderId;
  onImap?: (input: { provider: ImapProviderId; emailAddress: string; appPassword: string; host?: string }) => void;
}) {
  const preset = IMAP_PRESETS[props.provider];
  const [emailAddress, setEmailAddress] = useState("");
  const [appPassword, setAppPassword] = useState("");
  const [host, setHost] = useState(preset.host);
  const passwordLabel = props.provider === "hostinger" ? "Hostinger mailbox password" : `${nameOf(props.provider)} app password`;
  return (
    <form
      className="card imap-card"
      onSubmit={(event) => {
        event.preventDefault();
        props.onImap?.({ provider: props.provider, emailAddress, appPassword, host });
        setAppPassword("");
      }}
    >
      <div className="card-head">
        <ProviderMark provider={props.provider} />
        <div>
          <h3 className="h3">{nameOf(props.provider)}</h3>
          <p className="mono">Port {preset.port} · TLS</p>
        </div>
      </div>
      <p className="small instructions">{preset.instructions}</p>
      <label className="field">
        <span className="label">{nameOf(props.provider)} email</span>
        <input aria-label={`${nameOf(props.provider)} email`} autoComplete="username" placeholder={`${nameOf(props.provider)} email`} value={emailAddress} onChange={(event) => setEmailAddress(event.target.value)} />
      </label>
      {props.provider === "imap" ? (
        <label className="field">
          <span className="label">IMAP host</span>
          <input aria-label="IMAP host" placeholder="IMAP host" value={host} onChange={(event) => setHost(event.target.value)} />
        </label>
      ) : null}
      <label className="field">
        <span className="label">{passwordLabel}</span>
        <input aria-label={passwordLabel} autoComplete="current-password" type="password" placeholder={passwordLabel} value={appPassword} onChange={(event) => setAppPassword(event.target.value)} />
      </label>
      <button className="btn btn-primary full" type="submit">{props.provider === "hostinger" ? "Save Hostinger mailbox password" : `Save ${nameOf(props.provider)} app password`}</button>
    </form>
  );
}
