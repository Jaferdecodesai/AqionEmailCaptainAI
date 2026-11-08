import { ADMIN_CONSENT_COPY, HOSTINGER_DEFERRED_COPY, OAUTH_UNCONFIGURED_COPY } from "@emailcapain/domain";

export type MailboxView = {
  id?: string;
  provider: "gmail" | "outlook" | "hostinger";
  connectionState: string;
  emailAddress: string;
};

export function MailboxesPage(props: {
  oauthMode: string;
  mailboxes: MailboxView[];
  onConnect?: (provider: "gmail" | "outlook") => void;
  onDisconnect?: (mailbox: MailboxView) => void;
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
            {mailbox.provider !== "hostinger" && mailbox.connectionState !== "connected" ? (
              <button
                type="button"
                className="solid"
                disabled={props.oauthMode !== "configured"}
                onClick={() => props.onConnect?.(mailbox.provider as "gmail" | "outlook")}
              >
                {mailbox.provider === "gmail" ? "Connect Gmail" : "Connect Outlook"}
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
    </section>
  );
}
