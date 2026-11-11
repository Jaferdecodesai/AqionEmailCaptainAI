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

function Tick(props: { tone?: "violet" | "lime" }) {
  const color = props.tone === "lime" ? "#D6FD21" : "#673DE6";
  return (
    <svg className="tick" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="9" fill={color} fillOpacity="0.14" />
      <path d="M5.5 9.2l2.3 2.3 4.7-4.9" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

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
        </nav>
        <a className="btn btn-open" href="/inbox" onClick={go("/inbox")}>Open workspace</a>
      </header>
      <section className="hero-grid">
        <div className="hero-copy">
          <p className="pill"><i className="dot" />{PREVIEW_CONNECT_BANNER}</p>
          <p className="eyebrow">For mailboxes you already control</p>
          <h1 className="display">Automate Your Emails Using <em>Agentic AI</em></h1>
          <p className="lede">EmailCaptain AI scans your emails, sorts them by priority, drafts replies, creates documents and checks your junk folder so important mail is never missed.</p>
          <div className="hero-actions">
            <a className="btn btn-glow" href="#waitlist">Join the waitlist</a>
            <a className="btn btn-secondary" href="#workflow">How it works</a>
          </div>
          <p className="trust"><span>Never sends for you</span><span>Free during preview</span><span>We don't store email bodies</span></p>
        </div>
        <aside className="night category-demo" aria-label="Sample data, not a live mailbox">
          <span className="chip night">Sample data · not a live mailbox</span>
          <div className="category-tabs" role="tablist">
            {CATEGORIES.map((item) => (
              <button key={item.id} type="button" role="tab" aria-selected={category === item.id} onClick={() => setCategory(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <article className="example-card">
            <span className="chip violet">Example</span>
            <h2>{selected.subject}</h2>
            <p className="mono">{selected.from}</p>
            <p className="body">{selected.detail}</p>
          </article>
        </aside>
      </section>
      <section className="section" id="workflow" aria-label="How it works">
        <div className="section-head">
          <p className="eyebrow">Workflow</p>
          <h2 className="h2">How it works</h2>
        </div>
        <div className="workflow">
          <article className="card flow-card">
            <span className="step">1</span>
            <h3 className="h3">Sorts every email</h3>
            <p className="body">Puts mail into Needs reply, Important, Later, Newsletters, and Notifications.</p>
            <div className="divider" />
            <div className="ex-row"><span className="chip">Example</span><span className="small">Invoice from Acme · Needs reply</span></div>
          </article>
          <article className="card flow-card">
            <span className="step">2</span>
            <h3 className="h3">Parks junk, reversibly</h3>
            <p className="body">Moves junk to Trash. One tap brings it back.</p>
            <div className="divider" />
            <div className="ex-row"><span className="chip coral">Example</span><button className="btn btn-secondary" type="button">Undo</button></div>
          </article>
          <article className="card flow-card">
            <span className="step">3</span>
            <h3 className="h3">Drafts your reply</h3>
            <p className="body">Writes a reply and saves it in your Gmail or Outlook Drafts.</p>
            <div className="divider" />
            <div className="ex-row"><span className="chip lime">Saved to Drafts</span><span className="chip">Example</span></div>
          </article>
          <article className="card flow-card">
            <span className="step">4</span>
            <h3 className="h3">You hit send</h3>
            <p className="body">You review and send it from Gmail or Outlook. EmailCaptain AI has no send button.</p>
            <div className="divider" />
            <div className="ex-row"><p className="note">Sending happens in Gmail or Outlook</p></div>
          </article>
        </div>
      </section>
      <section className="section docs-row" id="documents">
        <article className="night doc-section" data-pad="doc-create">
          <p className="eyebrow">Documents</p>
          <h2 className="h2">Create and edit the file, then attach it.</h2>
          <p className="body">PDF, DOCX, and XLSX are built in the workspace. You can edit the text, save it again, download the file, and attach it to a draft. Each new file counts toward the monthly document quota. Saving an edit does not count again. Nothing is sent.</p>
          <div className="formats"><span className="chip night mono">PDF</span><span className="chip night mono">DOCX</span><span className="chip night mono">XLSX</span></div>
          <a className="btn btn-primary" href="/documents" onClick={go("/documents")}>Open the document editor</a>
        </article>
        <article className="card trust-strip" id="your-call" data-pad="your-call">
          <p className="eyebrow">Your call</p>
          <h2 className="h2">Your mailbox, your call.</h2>
          <p className="body">A draft is not a sent message. Trash and archive can be undone. Suggestions stay suggestions until you apply them.</p>
        </article>
      </section>
      <section className="section" id="pricing" aria-label="Pricing">
        <div className="section-head">
          <p className="eyebrow">Pricing</p>
          <h2 className="h2">Monthly plans</h2>
        </div>
        <div className="plan-grid">
          <article className="card plan-card">
            <span className="chip">Monthly</span>
            <h3 className="price">AED 50</h3>
            <p className="meta">1 mailbox · 10 documents a month</p>
            <div className="divider" />
            <ul className="ticks">
              <li><Tick /><span>Sort, park, and undo</span></li>
              <li><Tick /><span>Drafts saved in your mailbox</span></li>
            </ul>
            <a className="btn btn-glow full" href="#waitlist">Start with 1 mailbox</a>
          </article>
          <article className="card plan-card">
            <span className="chip">Monthly</span>
            <h3 className="price">AED 100</h3>
            <p className="meta">2 mailboxes · 15 documents a month each</p>
            <div className="divider" />
            <ul className="ticks">
              <li><Tick /><span>Everything in AED 50</span></li>
              <li><Tick /><span>Google Drive sandbox</span></li>
            </ul>
            <a className="btn btn-glow full" href="#waitlist">Start with 2 mailboxes</a>
          </article>
          <article className="night tr plan-card">
            <span className="chip lime">Best value</span>
            <h3 className="price">AED 150</h3>
            <p className="meta">3 mailboxes · 20 documents a month each</p>
            <div className="divider" />
            <ul className="ticks">
              <li><Tick tone="lime" /><span>Everything in AED 100</span></li>
              <li><Tick tone="lime" /><span>Google Drive sandbox</span></li>
            </ul>
            <a className="btn btn-primary full" href="#waitlist">Start with 3 mailboxes</a>
          </article>
        </div>
        <p className="small" style={{ textAlign: "center" }}>No card needed during preview. Charging is off.</p>
      </section>
      <section className="section">
        <form id="waitlist" className="night waitlist" onSubmit={join}>
          <p className="eyebrow">Waitlist</p>
          <h2 className="h2">Join the waitlist</h2>
          <p className="body">{PREVIEW_CONNECT_BANNER}</p>
          <div className="waitlist-fields">
            <label className="field">
              <span className="label">Email for the waitlist</span>
              <span className="waitlist-row">
                <input aria-label="Waitlist email" type="email" autoComplete="email" placeholder="you@company.com" value={email} onChange={(event) => setEmail(event.target.value)} />
                <button className="btn btn-primary" type="submit">Join the waitlist</button>
              </span>
            </label>
          </div>
          {queued ? <p role="status">You are on the waitlist. No email was sent.</p> : null}
        </form>
      </section>
      <footer className="foot">
        <span className="brand"><GraffitiEmblem size={28} /><span>{PRODUCT_NAME}</span></span>
        <span className="small">Never sends for you · Charging is off · © 2026 EmailCaptain AI</span>
      </footer>
    </div>
  );
}
