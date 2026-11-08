import { useState } from "react";
import { ASSISTANCE_OFF_COPY, BODY_PROCESSING_CONSENT, UNSAVED_DRAFT_WARNING } from "@emailcapain/domain";

export function DraftPage(props: {
  provider: "gmail" | "outlook";
  assistanceEnabled: boolean;
  providerDraftId: string | null;
  bodyConsentGranted: boolean;
  onConsentChange?: (accepted: boolean) => void;
  onSave?: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const savedLabel = props.provider === "gmail" ? "Saved in Gmail Drafts" : "Saved in Outlook Drafts";
  const action = props.provider === "gmail" ? "Save in Gmail Drafts" : "Save in Outlook Drafts";
  return (
    <section>
      <h2>Draft</h2>
      {props.providerDraftId ? <p>{savedLabel}</p> : <p>{UNSAVED_DRAFT_WARNING}</p>}
      {props.assistanceEnabled ? null : <p>{ASSISTANCE_OFF_COPY}</p>}
      <p>{BODY_PROCESSING_CONSENT}</p>
      {props.providerDraftId ? null : (
        <>
          <button type="button" onClick={() => props.onConsentChange?.(true)}>
            Allow content processing
          </button>
          <textarea aria-label="Draft text" value={text} onChange={(event) => setText(event.target.value)} />
          <button className="solid" type="button" disabled={!props.bodyConsentGranted} onClick={() => props.onSave?.(text)}>
            {action}
          </button>
        </>
      )}
    </section>
  );
}
