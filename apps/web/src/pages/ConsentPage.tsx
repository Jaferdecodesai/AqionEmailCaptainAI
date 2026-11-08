import { GMAIL_SCOPE_EXPLANATION, OUTLOOK_SCOPE_EXPLANATION } from "@emailcapain/domain";

export function ConsentPage() {
  return (
    <section>
      <h2>Permissions</h2>
      <p>{GMAIL_SCOPE_EXPLANATION}</p>
      <p>{OUTLOOK_SCOPE_EXPLANATION}</p>
    </section>
  );
}
