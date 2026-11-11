import { PRODUCT_NAME } from "@emailcapain/domain";
import { GraffitiEmblem } from "../brand/GraffitiEmblem";

export function LandingPage(props: { onNavigate?: (path: string) => void; signInConfigured?: boolean }) {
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
          <h1 className="display">Triage the mail you keep. The draft stays in <em>your mailbox.</em></h1>
          <p className="lede">EmailCaptain AI files what matters, parks junk you can undo, and saves a reply in Gmail or Outlook. You review and send it there.</p>
          <div className="hero-actions">
            <a className="btn btn-glow" href="/mailboxes" onClick={go("/mailboxes")}>Connect a mailbox</a>
            <a className="btn btn-secondary" href="/inbox" onClick={go("/inbox")}>Open workspace</a>
          </div>
          <p className="trust"><span>No send action</span><span>Charging is off</span><span>Bodies are not stored</span></p>
        </div>
        <aside className="preview-card" aria-label="Illustrative preview, not a live mailbox">
          <div className="preview-kicker">Illustrative preview · not a live mailbox</div>
          <div className="preview-chrome">
            <div className="preview-side">
              <strong>Accounts</strong>
              <span>No mailbox linked</span>
              <strong>Categories</strong>
              <span>Needs reply</span>
              <span>Later</span>
              <span>Newsletters</span>
            </div>
            <div className="preview-list">
              <div className="preview-row muted">Headers appear here after you connect.</div>
              <div className="preview-row muted">Nothing in this frame is your mail.</div>
            </div>
          </div>
        </aside>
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
