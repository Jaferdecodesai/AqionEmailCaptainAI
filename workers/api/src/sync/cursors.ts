export function applyHistoryStatus(status: number, incomingCursor: string | null): {
  fullSyncRequired: boolean;
  cursor: string | null;
} {
  if (status === 404 || status === 410) return { fullSyncRequired: true, cursor: null };
  return { fullSyncRequired: false, cursor: incomingCursor };
}
