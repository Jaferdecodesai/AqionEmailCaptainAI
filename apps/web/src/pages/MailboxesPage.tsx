import { useState } from "react";
import { ADMIN_CONSENT_COPY, HOSTINGER_DEFERRED_COPY, IMAP_PRESETS, OAUTH_UNCONFIGURED_COPY, type ImapProviderId } from "@emailcapain/domain";

export type MailboxView = {
  id?: string;
  provider: "gmail" | "outlook" | "hostinger" | ImapProviderId;
  connectionState: string;
  emailAddress: string;
};

export function MailboxesPage(props: {
  oauthMode: string;
  mailboxes: MailboxView[];
  onConnect?: (provider: "gmail" | "outlook") => void;
  onDisconnect?: (mailbox: MailboxView) => void;
  onImap?: (input: { provider: ImapProviderId; emailAddress: string; appPassword: string; host?: string }) => void;
}) {
  return (
    <section>
      <h2>Mailboxes</h2>
      {props.mailboxes.length === 0 ? <p>No mailbox is linked.</p> : null}
      {props.mailboxes.map((mailbox) => (
        <article className="row" key={`${mailbox.provider}-${mailbox.id ?? mailbox.emailAddress}`}>
          <div>
            <strong>{mailbox.provider}</strong>
            <div className="muted">{mailbox.emailAddress}</div>
          </div>
          <div>
            {mailbox.connectionState === "unconfigured" || props.oauthMode !== "configured" && mailbox.connectionState !== "connected" && mailbox.connectionState !== "admin_consent_required" && mailbox.provider !== "hostinger" ? (
              <p>{OAUTH_UNCONFIGURED_COPY}</p>
            ) : null}
            {mailbox.provider === "hostinger" ? <p>{HOSTINGER_DEFERRED_COPY}</p> : null}
            {mailbox.connectionState === "admin_consent_required" ? <p>{ADMIN_CONSENT_COPY}</p> : null}
            {mailbox.connectionState === "connected" ? <p>Connected</p> : null}
            {mailbox.provider === "gmail" && mailbox.connectionState !== "connected" ? (
              <button type="button" className="solid" disabled={props.oauthMode !== "configured"} onClick={() => props.onConnect?.("gmail")}>
                Connect Gmail
              </button>
            ) : null}
            {mailbox.provider === "outlook" && mailbox.connectionState !== "connected" ? (
              <button type="button" className="solid" disabled={props.oauthMode !== "configured"} onClick={() => props.onConnect?.("outlook")}>
                Connect Outlook
              </button>
            ) : null}
            {mailbox.connectionState === "connected" ? (
              <button type="button" onClick={() => props.onDisconnect?.(mailbox)}>
                Disconnect
              </button>
            ) : null}
          </div>
        </article>
      ))}
      <h2>App password</h2>
      <p className="muted">Yahoo, iCloud, Zoho, AOL, and other IMAP mailboxes use an app password. The password is sent once and is not kept in this browser.</p>
      {(Object.keys(IMAP_PRESETS) as ImapProviderId[]).map((provider) => (
        <ImapForm key={provider} provider={provider} onImap={props.onImap} />
      ))}
    </section>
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
      className="row"
      onSubmit={(event) => {
        event.preventDefault();
        props.onImap?.({ provider: props.provider, emailAddress, appPassword, host });
        setAppPassword("");
      }}
    >
      <div>
        <strong>{props.provider}</strong>
        <p>{preset.instructions}</p>
      </div>
      <div>
        <input aria-label={`${props.provider} email`} autoComplete="username" value={emailAddress} onChange={(event) => setEmailAddress(event.target.value)} />
        {props.provider === "imap" ? (
          <input aria-label="IMAP host" value={host} onChange={(event) => setHost(event.target.value)} />
        ) : null}
        <input aria-label={`${props.provider} app password`} autoComplete="current-password" type="password" value={appPassword} onChange={(event) => setAppPassword(event.target.value)} />
        <button className="solid" type="submit">Save {props.provider} app password</button>
      </div>
    </form>
  );
}
