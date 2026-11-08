import { useState } from "react";

export function CleanupPage(props: { mailboxId?: string }) {
  const [preview, setPreview] = useState<string>("Choose a grouping. Nothing is trashed until you confirm the exact list.");
  const [confirmed, setConfirmed] = useState(false);
  return (
    <section className="panel">
      <p className="eyebrow">Cleanup</p>
      <h1>Grouped mail</h1>
      <p className="muted">Sender, age, and size groups exclude pinned and starred messages. Trash stays reversible. There is no automatic trash.</p>
      <div className="actions">
        {(["sender", "age", "size"] as const).map((by) => (
          <button
            key={by}
            type="button"
            className="ghost"
            onClick={() => {
              if (!props.mailboxId) {
                setPreview("No mailbox is linked, so there is no cleanup preview.");
                return;
              }
              void fetch(`/api/mailboxes/${props.mailboxId}/cleanup?by=${by}`, { credentials: "same-origin" })
                .then((response) => response.json())
                .then((body) => setPreview(JSON.stringify(body)))
                .catch(() => setPreview("The cleanup preview did not load."));
            }}
          >
            Group by {by}
          </button>
        ))}
      </div>
      <pre className="mono">{preview}</pre>
      <button type="button" className="solid" disabled={!confirmed || !props.mailboxId} onClick={() => setPreview("Confirmation is required per selected id. This screen does not trash the whole folder.")}>
        Trash confirmed selection
      </button>
      <label>
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> I reviewed the exact ids
      </label>
    </section>
  );
}
