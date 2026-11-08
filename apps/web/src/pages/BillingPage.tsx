import { CHARGING_BANNER } from "@emailcapain/domain";

export function BillingPage() {
  return (
    <section className="banner">
      <p>{CHARGING_BANNER}</p>
      <p className="muted">No payment is collected in this preview.</p>
    </section>
  );
}
