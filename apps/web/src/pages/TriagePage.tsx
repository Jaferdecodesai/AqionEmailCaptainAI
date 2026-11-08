export function TriagePage(props: {
  messages: { id: string; providerMessageId?: string; subject: string; labelState?: "suggestion" | "applied" | null; category?: string | null; categoryState?: "suggestion" | "applied" | null }[];
  onTrash?: (messageId: string) => void;
  onUndo?: (messageId: string) => void;
  onArchive?: (messageId: string) => void;
  onSuggest?: (messageId: string) => void;
}) {
  return (
    <section className="panel">
      <h2>Important mail</h2>
      {props.messages.length === 0 ? <p>No messages in this workspace.</p> : null}
      {props.messages.map((message) => {
        const messageId = message.providerMessageId ?? message.id;
        return (
          <article className="row" key={message.id}>
            <span>{message.subject}</span>
            <span className="pill">{message.labelState === "applied" || message.categoryState === "applied" ? "Applied" : message.labelState === "suggestion" || message.categoryState === "suggestion" ? "Suggestion" : "Header"}</span>
            {message.category ? <span className="chip">{message.category.replaceAll("_", " ")}</span> : null}
            {props.onSuggest ? (
              <button type="button" onClick={() => props.onSuggest?.(messageId)}>Suggest category</button>
            ) : null}
            {props.onArchive ? (
              <button type="button" onClick={() => props.onArchive?.(messageId)}>Archive</button>
            ) : null}
            {props.onTrash ? (
              <button type="button" onClick={() => props.onTrash?.(messageId)}>
                Move to Trash
              </button>
            ) : null}
            {props.onUndo ? (
              <button type="button" onClick={() => props.onUndo?.(messageId)}>
                Undo Trash
              </button>
            ) : null}
          </article>
        );
      })}
    </section>
  );
}
