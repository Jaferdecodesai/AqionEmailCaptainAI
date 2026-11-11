export type PlanIntent = "one" | "two" | "three";

export function mailboxCap(planIntent: PlanIntent): 1 | 2 | 3 {
  if (planIntent === "three") return 3;
  if (planIntent === "two") return 2;
  return 1;
}

export function docsPerMailbox(planIntent: PlanIntent): 10 | 15 | 20 {
  if (planIntent === "three") return 20;
  if (planIntent === "two") return 15;
  return 10;
}

export function selectPlanIntent(input: {
  requested: PlanIntent;
  selfServeCapChanges: boolean;
}):
  | {
      planIntent: PlanIntent;
      billingStatus: "charging_disabled";
      billingPeriod: "unconfirmed";
      cap: 1 | 2 | 3;
      docsPerMailbox: 10 | 15 | 20;
    }
  | { error: "charging_disabled" } {
  if (input.requested !== "one" && !input.selfServeCapChanges) {
    return { error: "charging_disabled" };
  }
  return {
    planIntent: input.requested,
    billingStatus: "charging_disabled",
    billingPeriod: "unconfirmed",
    cap: mailboxCap(input.requested),
    docsPerMailbox: docsPerMailbox(input.requested),
  };
}

export function assignPlan(input: {
  requested: PlanIntent;
  adminToken: string | null;
  configuredToken: string | null;
}):
  | {
      planIntent: PlanIntent;
      billingStatus: "charging_disabled";
      billingPeriod: "unconfirmed";
      cap: 1 | 2 | 3;
      docsPerMailbox: 10 | 15 | 20;
      charged: false;
    }
  | { error: "plan_assignment_unconfigured" | "charging_disabled" } {
  if (!input.configuredToken) return { error: "plan_assignment_unconfigured" };
  if (!input.adminToken || input.adminToken !== input.configuredToken) return { error: "charging_disabled" };
  return {
    planIntent: input.requested,
    billingStatus: "charging_disabled",
    billingPeriod: "unconfirmed",
    cap: mailboxCap(input.requested),
    docsPerMailbox: docsPerMailbox(input.requested),
    charged: false,
  };
}

export function assertCanConnect(input: {
  cap: number;
  connectedCount: number;
}): { ok: true } | { ok: false; reason: "cap_reached" } {
  if (input.connectedCount >= input.cap) return { ok: false, reason: "cap_reached" };
  return { ok: true };
}

export function assertDocQuota(input: {
  planIntent: PlanIntent;
  usedThisMonth: number;
}): { ok: true } | { ok: false; reason: "doc_quota"; limit: number } {
  const limit = docsPerMailbox(input.planIntent);
  if (input.usedThisMonth >= limit) return { ok: false, reason: "doc_quota", limit };
  return { ok: true };
}
