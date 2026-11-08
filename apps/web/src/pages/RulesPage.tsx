import { useState } from "react";

export function RulesPage(props: { mailboxId?: string }) {
  const [sender, setSender] = useState("");
  const [result, setResult] = useState("Dry-run is the default. Nothing is applied until you confirm.");
  return (
    <section className="panel">
      <p className="eyebrow">Rules</p>
      <h1>Sender rules</h1>
      <p className="muted">Label, move, mark read, or archive. Rules cannot trash. Unsubscribe links are not fetched.</p>
      <input aria-label="Sender" value={sender} onChange={(event) => setSender(event.target.value)} placeholder="sender@example.com" />
      <div className="actions">
        <button
          type="button"
          className="solid"
          onClick={() => {
            if (!props.mailboxId) {
              setResult("No mailbox is linked, so the dry-run has no mail to match.");
              return;
            }
            void fetch(`/api/mailboxes/${props.mailboxId}/rules/dry-run`, {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ sender, action: "archive" }),
            })
              .then((response) => response.json())
              .then((body) => setResult(JSON.stringify(body)))
              .catch(() => setResult("The dry-run did not load."));
          }}
        >
          Dry-run archive
        </button>
      </div>
      <pre className="mono">{result}</pre>
    </section>
  );
}
