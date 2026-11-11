import { useState } from "react";

export type SavedDocument = { id: string; title: string; kind: "pdf" | "docx" | "xlsx" };

const KINDS = ["pdf", "docx", "xlsx"] as const;

function Tick() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="9" fill="#673DE6" fillOpacity="0.14" />
      <path d="M5.5 9.2l2.3 2.3 4.7-4.9" stroke="#673DE6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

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
  const [kind, setKind] = useState<(typeof KINDS)[number]>("pdf");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const used = props.used ?? 0;
  const limit = props.limit ?? 10;
  const quotaReached = used >= limit;
  const width = limit === 0 ? 0 : Math.min(100, Math.round((used / limit) * 100));
  return (
    <section className="card panel doc-panel" data-pad="doc-editor">
      <div className="field">
        <h2 className="screen-title">Document</h2>
        <p className="body">Create a PDF, Word file, or spreadsheet. Edit it, save it, download it, and attach it to a draft. The file is not sent.</p>
      </div>
      <div className="divider" />
      {quotaReached ? <p role="alert">Monthly document limit reached.</p> : null}
      {props.error ? <p role="alert">{props.error}</p> : null}
      {props.filename ? <p>Ready to attach {props.filename}</p> : null}
      <div className="editor">
        <div className="editor-form">
          <div className="field">
            <span className="label">Kind</span>
            <div className="seg" role="radiogroup" aria-label="Document kind">
              {KINDS.map((item) => (
                <button key={item} type="button" aria-pressed={kind === item} disabled={Boolean(editing)} onClick={() => setKind(item)}>
                  {item.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span className="label">Title</span>
            <input aria-label="Document title" placeholder="Q4 proposal for Northwind" value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="field">
            <span className="label">Document text</span>
            <textarea aria-label="Document text" placeholder="Write or paste the document text here. Save it, edit it again, download it, and attach it to a draft." value={text} onChange={(event) => setText(event.target.value)} />
          </label>
          <div className="editor-actions">
            {editing ? (
              <button className="btn btn-primary" type="button" onClick={() => props.onUpdate?.({ id: editing, title, text })}>Save edit</button>
            ) : (
              <button className="btn btn-primary" type="button" disabled={quotaReached} onClick={() => props.onCreate?.({ kind, title, text })}>Save document</button>
            )}
            <button className="btn" type="button" disabled={!props.filename} onClick={() => props.onDownload?.()}>Download</button>
            <button className="btn" type="button" disabled={!props.filename} onClick={() => props.onAttach?.()}>Attach to draft</button>
          </div>
          {!props.filename ? <p className="small">Download stays off until a file is saved.</p> : null}
        </div>
        <aside className="editor-aside">
          <div className="aside-note">
            <span className="label">This month</span>
            <p className="quota-figure">{used} of {limit}</p>
            <p className="small">documents used this month.</p>
            <div className="meter" aria-hidden="true"><i style={{ width: `${width}%` }} /></div>
          </div>
          <div className="aside-note">
            <span className="label">Saved documents</span>
            {(props.documents ?? []).length === 0 ? <p className="small">Saved files appear here. Open one to edit it. Saving an edit does not count again.</p> : null}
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
          </div>
          <ul className="aside-note">
            <li><Tick /><span>The file is not sent.</span></li>
            <li><Tick /><span>Attach it to a draft in your mailbox.</span></li>
          </ul>
        </aside>
      </div>
    </section>
  );
}
