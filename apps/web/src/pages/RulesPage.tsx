import { useState } from "react";

export function RulesPage(props: { mailboxId?: string }) {
  const [sender, setSender] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [result, setResult] = useState("Dry-run is the default. Apply uses the signed permit, not a separate action flag.");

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
          disabled={!props.mailboxId}
          onClick={() => {
            void fetch(`/api/mailboxes/${props.mailboxId}/rules/dry-run`, {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ sender, action: "archive" }),
            })
              .then((response) => response.json())
              .then((body: { token?: string; error?: string }) => {
                setToken(body.token ?? null);
                setResult(JSON.stringify(body));
              });
          }}
        >
          Dry-run archive
        </button>
        <button
          type="button"
          className="ghost"
          disabled={!props.mailboxId || !token}
          onClick={() => {
            void fetch(`/api/mailboxes/${props.mailboxId}/rules/apply`, {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ token }),
            })
              .then((response) => response.json())
              .then((body) => setResult(JSON.stringify(body)));
          }}
        >
          Apply signed rule
        </button>
      </div>
      <pre className="mono">{result}</pre>
    </section>
  );
}
