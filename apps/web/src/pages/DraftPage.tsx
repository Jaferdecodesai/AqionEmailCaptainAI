import { useEffect, useState } from "react";
import { ASSISTANCE_OFF_COPY, BODY_PROCESSING_CONSENT, UNSAVED_DRAFT_WARNING } from "@emailcapain/domain";

export type DraftDocument = { filename: string; contentType: string; base64: string };

function readDocument(file: File): Promise<DraftDocument> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const base64 = result.includes(",") ? (result.split(",")[1] ?? "") : btoa(result);
      resolve({ filename: file.name, contentType: file.type || "application/octet-stream", base64 });
    };
    reader.onerror = () => reject(reader.error ?? new Error("document read failed"));
    reader.readAsDataURL(file);
  });
}

export function DraftPage(props: {
  provider: "gmail" | "outlook";
  assistanceEnabled: boolean;
  providerDraftId: string | null;
  openUrl?: string | null;
  saveError?: string | null;
  savedDocuments?: { filename: string }[];
  bodyConsentGranted: boolean;
  initialTo?: string;
  initialSubject?: string;
  onConsentChange?: (accepted: boolean) => void;
  onSave?: (draft: { to: string; subject: string; text: string; documents: DraftDocument[] }) => void;
}) {
  const [text, setText] = useState("");
  const [to, setTo] = useState(props.initialTo ?? "");
  const [subject, setSubject] = useState(props.initialSubject ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const savedLabel = props.provider === "gmail" ? "Saved in Gmail Drafts" : "Saved in Outlook Drafts";
  const action = props.provider === "gmail" ? "Save in Gmail Drafts" : "Save in Outlook Drafts";

  useEffect(() => {
    setTo(props.initialTo ?? "");
    setSubject(props.initialSubject ?? "");
  }, [props.initialTo, props.initialSubject]);

  return (
    <section className="panel">
      <h2>Draft</h2>
      {props.providerDraftId ? <p>{savedLabel}</p> : <p>{UNSAVED_DRAFT_WARNING}</p>}
      {props.providerDraftId ? <p className="mono">{props.providerDraftId}</p> : null}
      {props.openUrl ? (
        <p>
          <a href={props.openUrl}>Open the provider drafts folder</a>
        </p>
      ) : null}
      {props.saveError ? <p role="alert">{props.saveError}</p> : null}
      {props.assistanceEnabled ? null : <p>{ASSISTANCE_OFF_COPY}</p>}
      <p>{BODY_PROCESSING_CONSENT}</p>
      <label>
        To
        <input aria-label="To" type="text" value={to} onChange={(event) => setTo(event.target.value)} />
      </label>
      <label>
        Subject
        <input aria-label="Subject" type="text" value={subject} onChange={(event) => setSubject(event.target.value)} />
      </label>
      <label>
        Attach a document
        <input
          aria-label="Attach a document"
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.txt,.csv,.png,.jpg,.jpeg,application/pdf"
          onChange={(event) => {
            const list = event.target.files;
            const next: File[] = [];
            if (list) {
              for (let index = 0; index < list.length; index += 1) {
                const file = typeof list.item === "function" ? list.item(index) : list[index];
                if (file) next.push(file);
              }
            }
            setFiles(next);
          }}
        />
      </label>
      {files.length > 0 ? (
        <ul>
          {files.map((file) => (
            <li key={file.name}>{file.name}</li>
          ))}
        </ul>
      ) : null}
      {props.savedDocuments && props.savedDocuments.length > 0 ? (
        <>
          <p>Included in the provider draft. This server does not keep the file.</p>
          <ul>
            {props.savedDocuments.map((document) => (
              <li key={document.filename}>{document.filename}</li>
            ))}
          </ul>
        </>
      ) : null}
      <textarea aria-label="Draft text" value={text} onChange={(event) => setText(event.target.value)} />
      {props.bodyConsentGranted ? null : (
        <button type="button" onClick={() => props.onConsentChange?.(true)}>
          Allow content processing
        </button>
      )}
      <button
        className="solid"
        type="button"
        disabled={!props.bodyConsentGranted || !props.onSave || !to.trim() || !subject.trim() || !text.trim()}
        onClick={() => {
          void Promise.all(files.map(readDocument)).then((documents) => props.onSave?.({ to, subject, text, documents }));
        }}
      >
        {action}
      </button>
    </section>
  );
}
