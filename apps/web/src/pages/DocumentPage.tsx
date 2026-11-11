import { useState } from "react";

export type SavedDocument = { id: string; title: string; kind: "pdf" | "docx" | "xlsx" };

export function DocumentPage(props: {
  documents?: SavedDocument[];
  used?: number;
  limit?: number;
  filename?: string | null;
  error?: string | null;
  onCreate?: (input: { kind: "pdf" | "docx" | "xlsx"; title: string; text: string }) => void;
  onOpen?: (id: string) => Promise<string | null>;
  onUpdate?: (input: { id: string; title: string; text: string }) => void;
  onDownload?: () => void;
  onAttach?: () => void;
}) {
  const [kind, setKind] = useState<"pdf" | "docx" | "xlsx">("pdf");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const quotaReached = props.limit !== undefined && props.used !== undefined && props.used >= props.limit;
  return (
    <section className="panel">
      <h2>Document</h2>
      <p className="muted">Create a PDF, Word file, or spreadsheet. Edit it, save it, download it, and attach it to a draft. The file is not sent.</p>
      {props.limit !== undefined ? <p>{props.used ?? 0} of {props.limit} documents used this month.</p> : null}
      {quotaReached ? <p role="alert">Monthly document limit reached.</p> : null}
      {props.error ? <p role="alert">{props.error}</p> : null}
      {props.filename ? <p>Ready to attach {props.filename}</p> : null}
      <ul>
        {(props.documents ?? []).map((document) => (
          <li key={document.id}>
            <button
              type="button"
              onClick={() => {
                setEditing(document.id);
                setTitle(document.title);
                setKind(document.kind);
                void Promise.resolve(props.onOpen?.(document.id)).then((next) => {
                  if (next) setText(next);
                });
              }}
            >
              Edit {document.title}
            </button>
          </li>
        ))}
      </ul>
      <label>
        Kind
        <select aria-label="Document kind" value={kind} onChange={(event) => setKind(event.target.value as "pdf" | "docx" | "xlsx")} disabled={Boolean(editing)}>
          <option value="pdf">PDF</option>
          <option value="docx">DOCX</option>
          <option value="xlsx">XLSX</option>
        </select>
      </label>
      <label>
        Title
        <input aria-label="Document title" value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <textarea aria-label="Document text" value={text} onChange={(event) => setText(event.target.value)} />
      {editing ? (
        <button className="btn btn-primary" type="button" onClick={() => props.onUpdate?.({ id: editing, title, text })}>Save edit</button>
      ) : (
        <button className="btn btn-primary" type="button" disabled={quotaReached} onClick={() => props.onCreate?.({ kind, title, text })}>
          Save document
        </button>
      )}
      <button type="button" disabled={!props.filename} onClick={() => props.onDownload?.()}>Download</button>
      {!props.filename ? <p className="muted">Download stays off until a file is saved.</p> : null}
      <button type="button" disabled={!props.filename} onClick={() => props.onAttach?.()}>Attach to draft</button>
    </section>
  );
}
