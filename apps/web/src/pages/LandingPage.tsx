import { useState } from "react";
import { PREVIEW_CONNECT_BANNER, PRODUCT_NAME } from "@emailcapain/domain";
import { GraffitiEmblem } from "../brand/GraffitiEmblem";

const EXAMPLES = [
  { subject: "Example · Invoice from Acme", chip: "Needs reply" },
  { subject: "Example · Weekly digest", chip: "Newsletters" },
  { subject: "Example · Sign-in alert", chip: "Notifications" },
];

export function LandingPage(props: {
  onNavigate?: (path: string) => void;
  signInConfigured?: boolean;
  onWaitlist?: (email: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [queued, setQueued] = useState(false);
  const go = (path: string) => (event: { preventDefault(): void }) => {
    if (!props.onNavigate) return;
    event.preventDefault();
    props.onNavigate(path);
  };
  const join = (event: { preventDefault(): void }) => {
    event.preventDefault();
    if (!email.includes("@")) return;
    props.onWaitlist?.(email);
    setQueued(true);
    setEmail("");
  };
  return (
    <div className="marketing">
      <header className="market-bar">
        <a className="brand" href="/" onClick={go("/")}>
          <GraffitiEmblem size={28} />
          <span>{PRODUCT_NAME}</span>
        </a>
        <nav className="market-links" aria-label="Marketing">
          <a href="#workflow">How it works</a>
          <a href="#pricing">Pricing</a>
          <a href="/inbox" onClick={go("/inbox")}>Open workspace</a>
        </nav>
        <div className="market-actions">
          <a className="btn btn-primary" href="/inbox" onClick={go("/inbox")}>Open workspace</a>
        </div>
      </header>
      <p className="preview-banner" role="status">{PREVIEW_CONNECT_BANNER}</p>
      <section className="hero">
        <div>
          <p className="eyebrow">For mailboxes you already control</p>
          <h1 className="display">Triage your inbox. You still hit send.</h1>
          <p className="lede">EmailCaptain AI sorts what matters, parks junk you can undo, and saves the reply in Gmail or Outlook. You review and send it there.</p>
          <div className="hero-actions">
            <a className="btn btn-primary" href="#waitlist">Join the waitlist</a>
            <a className="btn btn-secondary" href="/inbox" onClick={go("/inbox")}>Open workspace</a>
          </div>
          <p className="trust"><span>Never sends for you</span><span>Free during preview</span><span>We don't store email bodies</span></p>
        </div>
        <aside className="preview-card" aria-label="Sample data, not a live mailbox">
          <div className="preview-kicker">Sample data · not a live mailbox</div>
          {EXAMPLES.map((row) => (
            <div className="preview-row" key={row.subject}>
              <strong>{row.subject}</strong>
              <span className="chip">Example · {row.chip}</span>
            </div>
          ))}
          <p className="muted">Example mail only. Nothing here is from a mailbox.</p>
        </aside>
      </section>
      <section className="workflow" id="workflow" aria-label="How it works">
        <article className="flow-card">
          <p className="step">1</p>
          <h2>Sorts every email</h2>
          <p>Puts mail into Needs reply, Important, Later, Newsletters, and Notifications.</p>
          <p className="example"><span className="chip">Example</span> Invoice from Acme · Needs reply</p>
        </article>
        <article className="flow-card">
          <p className="step">2</p>
          <h2>Parks junk, reversibly</h2>
          <p>Moves junk to Trash. One tap brings it back.</p>
          <p className="example"><span className="chip tag-attention">Example</span> <button type="button">Undo</button></p>
        </article>
        <article className="flow-card">
          <p className="step">3</p>
          <h2>Drafts your reply</h2>
          <p>Writes a reply and saves it in your Gmail or Outlook Drafts.</p>
          <p className="example"><span className="tag-success">Saved to Drafts</span> <span className="chip">Example</span></p>
        </article>
        <article className="flow-card">
          <p className="step">4</p>
          <h2>You hit send</h2>
          <p>You review and send it from Gmail or Outlook. EmailCaptain AI has no send button.</p>
          <p className="example"><button type="button" disabled>Send in Gmail or Outlook</button> <span>Disabled: EmailCaptain AI does not send.</span> <span className="chip">Example</span></p>
        </article>
      </section>
      <section className="trust-strip" id="your-call">
        <h2>Your mailbox, your call.</h2>
        <p>A draft is not a sent message. Trash and archive can be undone. Suggestions stay suggestions until you apply them.</p>
      </section>
      <section className="pricing" id="pricing" aria-label="Pricing">
        <h2>Monthly plans</h2>
        <div className="plan-grid">
          <article className="plan-card">
            <h3>AED 50</h3>
            <p>1 mailbox · 10 documents a month</p>
            <ul>
              <li>Sort, park, and undo</li>
              <li>Drafts saved in your mailbox</li>
            </ul>
            <a className="btn btn-primary" href="#waitlist">Start with 1 mailbox</a>
          </article>
          <article className="plan-card">
            <h3>AED 100</h3>
            <p>2 mailboxes · 15 documents a month each</p>
            <ul>
              <li>Everything in AED 50</li>
              <li>Google Drive sandbox</li>
            </ul>
            <a className="btn btn-primary" href="#waitlist">Start with 2 mailboxes</a>
          </article>
          <article className="plan-card">
            <p className="tag-success">Best value</p>
            <h3>AED 150</h3>
            <p>3 mailboxes · 20 documents a month each</p>
            <ul>
              <li>Everything in AED 100</li>
              <li>Google Drive sandbox</li>
            </ul>
            <a className="btn btn-primary" href="#waitlist">Start with 3 mailboxes</a>
          </article>
        </div>
        <p className="muted">No card needed during preview. Charging is off.</p>
        <form id="waitlist" className="waitlist" onSubmit={join}>
          <label>
            Email for the waitlist
            <input aria-label="Waitlist email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <button className="btn btn-primary" type="submit">Join the waitlist</button>
          {queued ? <p role="status">You are on the waitlist. No email was sent.</p> : null}
        </form>
      </section>
    </div>
  );
}
