import { useState } from "react";

export function RemindersPage(props: {
  reminders: { id: string; note: string; status: "pending" | "scheduled" | "completed" | "cancelled"; scheduledFor?: string | null }[];
  onCreate?: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  return (
    <section>
      <h2>Reminders</h2>
      {props.reminders.length === 0 ? <p>No reminders yet.</p> : null}
      {props.reminders.map((reminder) => (
        <article className="row" key={reminder.id}>
          <span>{reminder.note}</span>
          <span className="pill">{reminder.status === "scheduled" ? "Scheduled" : reminder.status === "pending" ? "Pending" : reminder.status}</span>
        </article>
      ))}
      {props.onCreate ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!note.trim()) return;
            props.onCreate?.(note.trim());
            setNote("");
          }}
        >
          <input aria-label="Reminder note" value={note} onChange={(event) => setNote(event.target.value)} />
          <button type="submit">Add reminder</button>
        </form>
      ) : null}
    </section>
  );
}
