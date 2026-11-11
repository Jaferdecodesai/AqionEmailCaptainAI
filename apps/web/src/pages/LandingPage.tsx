import { useState } from "react";
import { PREVIEW_CONNECT_BANNER, PRODUCT_NAME } from "@emailcapain/domain";
import { GraffitiEmblem } from "../brand/GraffitiEmblem";

const CATEGORIES = [
  { id: "needs_reply", label: "Needs reply", subject: "Example · Invoice from Acme", from: "Example · billing@acme.test", detail: "Someone is waiting on a reply." },
  { id: "important", label: "Important", subject: "Example · Contract signature", from: "Example · legal@northwind.test", detail: "Keep this near the top." },
  { id: "later", label: "Later", subject: "Example · Conference notes", from: "Example · events@summit.test", detail: "Open this when you have time." },
  { id: "newsletters", label: "Newsletters", subject: "Example · Weekly digest", from: "Example · news@digest.test", detail: "Regular mail you did not ask to answer." },
  { id: "notifications", label: "Notifications", subject: "Example · Sign-in alert", from: "Example · security@accounts.test", detail: "An alert, not a conversation." },
  { id: "junk", label: "Junk check", subject: "Example · You have won", from: "Example · prizes@unknown.test", detail: "Parked in Trash. Undo brings it back." },
] as const;

export function LandingPage(props: {
  onNavigate?: (path: string) => void;
  signInConfigured?: boolean;
  onWaitlist?: (email: string) => void;
}) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]["id"]>("needs_reply");
  const selected = CATEGORIES.find((item) => item.id === category) ?? CATEGORIES[0];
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
          <h1 className="display">Handle your emails using agentic AI.</h1>
          <p className="lede">EmailCaptain AI scans your emails, sorts them by priority, drafts replies, creates documents and checks your junk folder so important mail is never missed.</p>
          <div className="hero-actions">
            <a className="btn btn-primary" href="#waitlist">Join the waitlist</a>
            <a className="btn btn-secondary" href="/inbox" onClick={go("/inbox")}>Open workspace</a>
          </div>
          <p className="trust"><span>Never sends for you</span><span>Free during preview</span><span>We don't store email bodies</span></p>
        </div>
      </section>
      <section className="category-demo" id="categories" aria-label="Sample data, not a live mailbox">
        <div className="preview-kicker">Sample data · not a live mailbox</div>
        <div className="category-tabs" role="tablist">
          {CATEGORIES.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={category === item.id} onClick={() => setCategory(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <article className="preview-card">
          <p className="chip">Example</p>
          <h2>{selected.subject}</h2>
          <p>{selected.from}</p>
          <p className="muted">{selected.detail}</p>
        </article>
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
      <section className="doc-section" id="documents" aria-label="Documents">
        <h2>Create and edit the file, then attach it.</h2>
        <p>PDF, DOCX, and XLSX are built in the workspace. You can edit the text, save it again, download the file, and attach it to a draft. Each new file counts toward the monthly document quota. Saving an edit does not count again. Nothing is sent.</p>
        <a className="btn btn-primary" href="/documents" onClick={go("/documents")}>Open the document editor</a>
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
