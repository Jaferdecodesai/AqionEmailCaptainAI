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
  return (
    <section>
      <h2>Mailboxes</h2>
      <p className="preview-banner" role="status">{PREVIEW_CONNECT_BANNER}</p>
      {listed.map((mailbox) => {
        const connected = mailbox.connectionState === "connected" && Boolean(mailbox.emailAddress);
        return (
          <article className="provider-row" key={`${mailbox.provider}-${mailbox.id ?? "slot"}`}>
            <ProviderMark provider={mailbox.provider} />
            <div>
              <strong>{nameOf(mailbox.provider)}</strong>
              <p>{mailbox.provider === "gmail" ? "Reads headers, changes labels and Trash, and saves drafts." : "Reads headers, changes mail and Trash, and saves drafts."}</p>
              <details>
                <summary>Details</summary>
                <ul className="perm-rows">
                  <li>Can read: headers</li>
                  <li>Can change: labels, Trash (undoable), Drafts</li>
                  <li>Never sends</li>
                </ul>
                {mailbox.provider === "gmail" ? <p>Google's consent screen can still mention sending, because Google has no drafts-only permission.</p> : null}
              </details>
              {mailbox.connectionState === "admin_consent_required" ? <p>{ADMIN_CONSENT_COPY}</p> : null}
            </div>
            <div>
              {connected ? (
                <>
                  <p className="tag-success">Connected as {mailbox.emailAddress}</p>
                  <button type="button" onClick={() => props.onDisconnect?.(mailbox)}>Disconnect</button>
                </>
              ) : oauthReady ? (
                <button type="button" className="btn btn-primary" onClick={() => props.onConnect?.(mailbox.provider as "gmail" | "outlook")}>
                  Connect {nameOf(mailbox.provider)}
                </button>
              ) : (
                <a className="btn btn-primary" href="#mailbox-waitlist">Join the waitlist</a>
              )}
            </div>
          </article>
        );
      })}
      <h2>App password</h2>
      <p className="muted">Yahoo, iCloud, Zoho, AOL, and other IMAP mailboxes use an app password. It is sent once and is not kept in this browser.</p>
      {(Object.keys(IMAP_PRESETS) as ImapProviderId[]).map((provider) => (
        <ImapForm key={provider} provider={provider} onImap={props.onImap} />
      ))}
      <form
        id="mailbox-waitlist"
        className="waitlist"
        onSubmit={(event) => {
          event.preventDefault();
          if (!email.includes("@")) return;
          props.onWaitlist?.(email);
          setQueued(true);
          setEmail("");
        }}
      >
        <label>
          Email for the waitlist
          <input aria-label="Mailbox waitlist email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <button className="btn btn-primary" type="submit">Join the waitlist</button>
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
  return (
    <form
      className="provider-row"
      onSubmit={(event) => {
        event.preventDefault();
        props.onImap?.({ provider: props.provider, emailAddress, appPassword, host });
        setAppPassword("");
      }}
    >
      <ProviderMark provider={props.provider} />
      <div>
        <strong>{nameOf(props.provider)}</strong>
        <p>Port {preset.port} · TLS</p>
        <p>{preset.instructions}</p>
      </div>
      <div>
        <input aria-label={`${nameOf(props.provider)} email`} autoComplete="username" value={emailAddress} onChange={(event) => setEmailAddress(event.target.value)} />
        {props.provider === "imap" ? <input aria-label="IMAP host" value={host} onChange={(event) => setHost(event.target.value)} /> : null}
        <input aria-label={props.provider === "hostinger" ? "Hostinger mailbox password" : `${nameOf(props.provider)} app password`} autoComplete="current-password" type="password" value={appPassword} onChange={(event) => setAppPassword(event.target.value)} />
        <button className="btn btn-primary" type="submit">{props.provider === "hostinger" ? "Save Hostinger mailbox password" : `Save ${nameOf(props.provider)} app password`}</button>
      </div>
    </form>
  );
}
