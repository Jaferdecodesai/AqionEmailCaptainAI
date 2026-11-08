export type PlanIntent = "one" | "three";

export function mailboxCap(planIntent: PlanIntent): 1 | 3 {
  return planIntent === "three" ? 3 : 1;
}

export function selectPlanIntent(input: {
  requested: PlanIntent;
  selfServeCapChanges: boolean;
}):
  | {
      planIntent: PlanIntent;
      billingStatus: "charging_disabled";
      billingPeriod: "unconfirmed";
      cap: 1 | 3;
    }
  | { error: "charging_disabled" } {
  if (input.requested === "three" && !input.selfServeCapChanges) {
    return { error: "charging_disabled" };
  }
  const cap = mailboxCap(input.requested);
  return {
    planIntent: input.requested,
    billingStatus: "charging_disabled",
    billingPeriod: "unconfirmed",
    cap,
  };
}

export function assertCanConnect(input: {
  cap: number;
  connectedCount: number;
}): { ok: true } | { ok: false; reason: "cap_reached" } {
  if (input.connectedCount >= input.cap) return { ok: false, reason: "cap_reached" };
  return { ok: true };
}
