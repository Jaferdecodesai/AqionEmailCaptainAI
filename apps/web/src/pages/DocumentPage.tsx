import { useState } from "react";

export function DocumentPage(props: {
  onCreate?: (input: { kind: "pdf" | "docx" | "xlsx"; title: string; text: string }) => void;
  filename?: string | null;
  error?: string | null;
}) {
  const [kind, setKind] = useState<"pdf" | "docx" | "xlsx">("pdf");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  return (
    <section className="panel">
      <h2>Document</h2>
      <p className="muted">Create a PDF, Word file, or spreadsheet, then attach it to a draft. The file is not sent.</p>
      {props.error ? <p role="alert">{props.error}</p> : null}
      {props.filename ? <p>Ready to attach {props.filename}</p> : null}
      <label>
        Kind
        <select aria-label="Document kind" value={kind} onChange={(event) => setKind(event.target.value as "pdf" | "docx" | "xlsx")}>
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
      <button className="solid" type="button" onClick={() => props.onCreate?.({ kind, title, text })}>
        Save document
      </button>
    </section>
  );
}
