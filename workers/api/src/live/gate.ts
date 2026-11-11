export function assertLiveGate(env: {
  LIVE_PROVIDER_TESTS?: string;
  DISPOSABLE_MAILBOX_APPROVED?: string;
}): { run: true } | { run: false; reason: "live provider tests skipped" } {
  if (env.LIVE_PROVIDER_TESTS === "1" && env.DISPOSABLE_MAILBOX_APPROVED === "1") return { run: true };
  return { run: false, reason: "live provider tests skipped" };
}
