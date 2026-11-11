import { useState } from "react";
import { PRODUCT_NAME } from "@emailcapain/domain";
import { GraffitiEmblem } from "../brand/GraffitiEmblem";

const SAMPLE_MAIL = [
  { id: "s1", category: "needs_reply", subject: "Sample: Lease question", from: "sample.sender@example.com" },
  { id: "s2", category: "important", subject: "Sample: Invoice 104", from: "sample.billing@example.com" },
  { id: "s3", category: "later", subject: "Sample: Read this weekend", from: "sample.notes@example.com" },
  { id: "s4", category: "newsletters", subject: "Sample: Weekly digest", from: "sample.news@example.com" },
  { id: "s5", category: "notifications", subject: "Sample: Sign-in alert", from: "sample.notify@example.com" },
] as const;

const SAMPLE_CATEGORIES = ["all", "needs_reply", "important", "later", "newsletters", "notifications"] as const;

export function LandingPage(props: { onNavigate?: (path: string) => void; signInConfigured?: boolean }) {
  const [category, setCategory] = useState<(typeof SAMPLE_CATEGORIES)[number]>("all");
  const [docTitle, setDocTitle] = useState("Sample brief");
  const [docText, setDocText] = useState("This sample document is not saved and is not attached to any mailbox.");
  const visible = category === "all" ? SAMPLE_MAIL : SAMPLE_MAIL.filter((row) => row.category === category);
  const go = (path: string) => (event: { preventDefault(): void }) => {
    if (!props.onNavigate) return;
    event.preventDefault();
    props.onNavigate(path);
  };
  return (
    <div className="marketing">
      <header className="market-bar">
        <a className="brand" href="/" onClick={go("/")}>
          <GraffitiEmblem size={28} />
          <span>{PRODUCT_NAME}</span>
        </a>
        <nav className="market-links" aria-label="Marketing">
          <a href="#promise" onClick={(event) => event.preventDefault()}>The promise</a>
          <a href="/settings" onClick={go("/settings")}>Pricing</a>
          <a href="/inbox" onClick={go("/inbox")}>Workspace</a>
        </nav>
        <div className="market-actions">
          {props.signInConfigured ? <span className="status-pill"><i /> Workspace ready</span> : <span className="status-pill"><i /> Sign-in is not configured.</span>}
          <a className="btn btn-primary" href="/inbox" onClick={go("/inbox")}>Open workspace</a>
        </div>
      </header>
      <section className="hero">
        <div>
          <p className="eyebrow">For mailboxes you already control</p>
          <h1 className="display">Sort the mail. Write the document. The draft stays in <em>your mailbox.</em></h1>
          <p className="lede">EmailCaptain AI files what matters, parks junk you can undo, and saves a reply plus a PDF, Word, or spreadsheet draft in the mailbox you connect. You review and send it there.</p>
          <div className="hero-actions">
            <a className="btn btn-glow" href="/mailboxes" onClick={go("/mailboxes")}>Connect a mailbox</a>
            <a className="btn btn-secondary" href="/inbox" onClick={go("/inbox")}>Open workspace</a>
          </div>
          <p className="trust"><span>No send action</span><span>Charging is off</span><span>Bodies are not stored</span></p>
        </div>
        <aside className="preview-card" aria-label="Sample data, not a live mailbox">
          <div className="preview-kicker">Sample data · not a live mailbox</div>
          <div className="preview-chrome">
            <div className="preview-side">
              <strong>Categories</strong>
              {SAMPLE_CATEGORIES.map((item) => (
                <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>
                  {item === "all" ? "All" : item.replaceAll("_", " ")}
                </button>
              ))}
            </div>
            <div className="preview-list">
              {visible.map((row) => (
                <div className="preview-row" key={row.id}>
                  <strong>{row.subject}</strong>
                  <div className="muted">{row.from}</div>
                </div>
              ))}
              <p className="muted">Sample data only. These rows are not messages from a mailbox.</p>
            </div>
          </div>
          <div className="sample-doc">
            <p className="eyebrow">Sample document</p>
            <label>
              Title
              <input aria-label="Sample document title" value={docTitle} onChange={(event) => setDocTitle(event.target.value)} />
            </label>
            <label>
              Text
              <textarea aria-label="Sample document text" value={docText} onChange={(event) => setDocText(event.target.value)} />
            </label>
            <p className="muted">Sample data. Editing here does not create a file or attach it to mail.</p>
          </div>
        </aside>
      </section>
      <section className="workflow" aria-label="Workflow">
        <article className="flow-card flow-blue">
          <h2>Triage</h2>
          <p>Needs reply, important, later, newsletters, and notifications stay suggestions until you apply them.</p>
        </article>
        <article className="flow-card flow-lime">
          <h2>Drafts</h2>
          <p>The reply waits in your provider drafts folder. EmailCaptain AI does not send it.</p>
        </article>
        <article className="flow-card flow-coral">
          <h2>Documents</h2>
          <p>Write a PDF, Word file, or spreadsheet, then attach it when you save the draft.</p>
        </article>
      </section>
      <section className="promise" id="promise">
        <article className="promise-dark">
          <p className="eyebrow light">What it will not do</p>
          <h2>A draft is not a sent message.</h2>
          <ul>
            <li>No send button in EmailCaptain AI</li>
            <li>No permanent delete</li>
            <li>No invented message counts</li>
          </ul>
        </article>
        <article className="promise-light">
          <p className="eyebrow">What you keep</p>
          <h2>Fewer tabs. <em className="mint">You decide.</em></h2>
          <ul>
            <li>Suggestions stay suggestions until you apply them</li>
            <li>Trash and archive can be undone</li>
            <li>The reply waits in the provider drafts folder</li>
          </ul>
        </article>
      </section>
    </div>
  );
}
