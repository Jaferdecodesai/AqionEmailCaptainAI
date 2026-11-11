export function writeAudit(
  sink: (line: string) => void,
  event: { workspaceId: string; action: string; result: string; body?: string; refreshToken?: string },
): void {
  sink(JSON.stringify({ workspaceId: event.workspaceId, action: event.action, result: event.result }));
}
