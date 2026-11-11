import { useState } from "react";

export function DrivePage(props: {
  configured: boolean;
  connected: boolean;
  scope: string;
  error?: string | null;
  files: { id: string; name: string; webViewLink: string | null }[];
  onCreate?: (input: { name: string; mimeType: string }) => void;
  onOpen?: (id: string) => void;
}) {
  const [name, setName] = useState("Sandbox note");
  const blocked = !props.configured || !props.connected;
  const reason = !props.configured ? "Google Drive is not configured." : "Connect Google Drive before creating files.";
  return (
    <section className="panel">
      <h2>Google Drive sandbox</h2>
      <p>Included with AED 100 and AED 150. Scope: {props.scope}</p>
      {props.error ? <p role="alert">{props.error}</p> : null}
      {!props.configured ? <p role="status">Google Drive is not configured.</p> : null}
      <label>
        File name
        <input aria-label="Drive file name" value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <button type="button" className="btn btn-primary" disabled={blocked} onClick={() => props.onCreate?.({ name: "EmailCaptain AI sandbox", mimeType: "application/vnd.google-apps.folder" })}>
        Create sandbox folder
      </button>
      <button type="button" className="btn btn-primary" disabled={blocked} onClick={() => props.onCreate?.({ name, mimeType: "text/plain" })}>
        Create sandbox file
      </button>
      {blocked ? <p className="muted">{reason}</p> : null}
      <ul>
        {props.files.map((file) => (
          <li key={file.id}>
            <button type="button" onClick={() => props.onOpen?.(file.id)}>Open {file.name}</button>
            {file.webViewLink ? <a href={file.webViewLink}>Open in Google Drive</a> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
