import { useState } from "react";

type Preview = {
  groups?: { key: string; label: string; count: number; messageIds: string[] }[];
  excludedIds?: string[];
  token?: string;
  error?: string;
};

export function CleanupPage(props: { mailboxId?: string }) {
  const [preview, setPreview] = useState<Preview>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [result, setResult] = useState("Choose a grouping. Nothing is trashed until the server signs the exact ids.");

  async function load(by: "sender" | "age" | "size") {
    if (!props.mailboxId) {
      setResult("No mailbox is linked, so there is no cleanup preview.");
      return;
    }
    const response = await fetch(`/api/mailboxes/${props.mailboxId}/cleanup?by=${by}`, { credentials: "same-origin" });
    const body = (await response.json()) as Preview;
    setPreview(body);
    setSelected([]);
    setResult(response.ok ? "Select ids, then ask the server for a permit." : "The cleanup preview did not load.");
  }

  return (
    <section className="panel">
      <p className="eyebrow">Cleanup</p>
      <h1>Grouped mail</h1>
      <p className="muted">Sender, age, and size groups exclude pinned and starred messages. Trash stays reversible. There is no automatic trash.</p>
      <div className="actions">
        {(["sender", "age", "size"] as const).map((by) => (
          <button key={by} type="button" className="ghost" onClick={() => void load(by)}>
            Group by {by}
          </button>
        ))}
      </div>
      {(preview.groups ?? []).map((group) => (
        <article className="row" key={group.key}>
          <span>{group.label}</span>
          <span className="mono">{group.count}</span>
          {group.messageIds.map((id) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={selected.includes(id)}
                onChange={(event) => setSelected((current) => (event.target.checked ? [...current, id] : current.filter((item) => item !== id)))}
              />
              {id}
            </label>
          ))}
        </article>
      ))}
      <div className="actions">
        <button
          type="button"
          className="ghost"
          disabled={!props.mailboxId || selected.length === 0}
          onClick={() => {
            void fetch(`/api/mailboxes/${props.mailboxId}/cleanup/preview`, {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ messageIds: selected, by: "sender" }),
            })
              .then((response) => response.json())
              .then((body: Preview) => {
                setPreview((current) => ({ ...current, token: body.token, error: body.error }));
                setResult(body.token ? `Permit covers ${selected.join(", ")}.` : body.error ?? "No permit.");
              });
          }}
        >
          Sign this selection
        </button>
        <button
          type="button"
          className="solid"
          disabled={!props.mailboxId || !preview.token}
          onClick={() => {
            void fetch(`/api/mailboxes/${props.mailboxId}/cleanup`, {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ token: preview.token }),
            })
              .then((response) => response.json())
              .then((body) => setResult(JSON.stringify(body)));
          }}
        >
          Trash confirmed selection
        </button>
      </div>
      <p className="mono">{result}</p>
    </section>
  );
}
