export const INBOX_CATEGORIES = ["needs_reply", "important", "later", "newsletters", "notifications"] as const;
export type InboxCategory = (typeof INBOX_CATEGORIES)[number];
export type CategoryState = "suggestion" | "applied";
export type RuleAction = "label" | "move" | "read" | "archive";

const PROTECTED = new Set(["STARRED", "PINNED", "EC_PINNED"]);

export function isProtectedMessage(labelIds: readonly string[]): boolean {
  return labelIds.some((label) => PROTECTED.has(label));
}

export function suggestInboxCategory(input: {
  from: string;
  subject: string;
  labelIds?: readonly string[];
}): { category: InboxCategory; state: "suggestion"; reason: string } {
  const from = input.from.toLowerCase();
  const subject = input.subject.toLowerCase();
  const labels = input.labelIds ?? [];
  if (labels.includes("IMPORTANT") || labels.includes("EC_CAT:important")) {
    return { category: "important", state: "suggestion", reason: "important label" };
  }
  if (/newsletter|digest|unsubscribe/.test(subject) || /newsletter|digest/.test(from)) {
    return { category: "newsletters", state: "suggestion", reason: "newsletter wording" };
  }
  if (/no-?reply|notifications@|notify@/.test(from)) {
    return { category: "notifications", state: "suggestion", reason: "automated sender" };
  }
  return { category: "needs_reply", state: "suggestion", reason: "person-to-person header" };
}

export function suggestWithCorrection(
  input: { from: string; subject: string; labelIds?: readonly string[] },
  corrections: readonly { from: string; category: InboxCategory }[],
): { category: InboxCategory; state: "suggestion"; reason: string } {
  const from = input.from.toLowerCase();
  const correction = corrections.find((item) => item.from.toLowerCase() === from);
  if (correction) return { category: correction.category, state: "suggestion", reason: "your earlier correction" };
  return suggestInboxCategory(input);
}

export function applyInboxCategory(input: {
  suggested: InboxCategory;
  chosen: InboxCategory;
}): { category: InboxCategory; state: "applied"; corrected: boolean } {
  return { category: input.chosen, state: "applied", corrected: input.chosen !== input.suggested };
}

export function categoryFromLabels(labelIds: readonly string[]): {
  category: InboxCategory | null;
  state: CategoryState | null;
} {
  const raw = labelIds.find((label) => label.startsWith("EC_CAT:"))?.slice("EC_CAT:".length) ?? null;
  const category = INBOX_CATEGORIES.find((item) => item === raw) ?? null;
  const state = labelIds.includes("EC_CATSTATE:applied") ? "applied" : category ? "suggestion" : null;
  return { category, state };
}

export function categoryLabels(category: InboxCategory, state: CategoryState, corrected: boolean): string[] {
  return [`EC_CAT:${category}`, state === "applied" ? "EC_CATSTATE:applied" : "EC_CATSTATE:suggestion", ...(corrected ? [`EC_CORRECT:${category}`] : [])];
}

export type CleanupMessage = {
  id: string;
  providerMessageId: string;
  from: string;
  subject: string;
  internalDate: string;
  size: number;
  labelIds: readonly string[];
};

export type CleanupGroup = {
  key: string;
  label: string;
  count: number;
  messageIds: string[];
};

function ageBucket(internalDate: string, nowIso: string): string {
  const age = Date.parse(nowIso) - Date.parse(internalDate);
  const day = 24 * 60 * 60 * 1000;
  if (Number.isNaN(age)) return "Unknown age";
  if (age < 7 * day) return "Newer than 7 days";
  if (age < 30 * day) return "7 to 30 days";
  return "Older than 30 days";
}

function sizeBucket(size: number): string {
  if (size < 100_000) return "Under 100 KB";
  if (size < 1_000_000) return "100 KB to 1 MB";
  return "Over 1 MB";
}

export function cleanupGroups(
  messages: readonly CleanupMessage[],
  by: "sender" | "age" | "size",
  nowIso: string,
): { groups: CleanupGroup[]; excludedIds: string[] } {
  const excludedIds = messages.filter((message) => isProtectedMessage(message.labelIds)).map((message) => message.providerMessageId);
  const open = messages.filter((message) => !isProtectedMessage(message.labelIds));
  const buckets = new Map<string, CleanupMessage[]>();
  for (const message of open) {
    const key =
      by === "sender" ? message.from || "(no sender)" : by === "age" ? ageBucket(message.internalDate, nowIso) : sizeBucket(message.size);
    const list = buckets.get(key) ?? [];
    list.push(message);
    buckets.set(key, list);
  }
  const groups = [...buckets.entries()].map(([key, rows]) => ({
    key,
    label: key,
    count: rows.length,
    messageIds: rows.map((row) => row.providerMessageId),
  }));
  return { groups, excludedIds };
}

export type ActionPermit = {
  workspaceId: string;
  mailboxId: string;
  action: "trash" | RuleAction;
  messageIds: string[];
  expiresAt: string;
  sender?: string;
};

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function copyBytes(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

async function hmacKey(key: Uint8Array, usages: KeyUsage[]): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", copyBytes(key), { name: "HMAC", hash: "SHA-256" }, false, usages);
}

export function selectableIds(
  requested: readonly string[],
  groups: readonly CleanupGroup[],
): { ok: true; messageIds: string[] } | { ok: false; error: "empty_selection" | "unknown_message" } {
  const allowed = new Set(groups.flatMap((group) => group.messageIds));
  const messageIds = [...new Set(requested)];
  if (messageIds.length === 0) return { ok: false, error: "empty_selection" };
  if (messageIds.some((id) => !allowed.has(id))) return { ok: false, error: "unknown_message" };
  return { ok: true, messageIds };
}

export async function issueActionPermit(permit: ActionPermit, key: Uint8Array): Promise<string> {
  const payload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(permit)));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(key, ["sign"]), new TextEncoder().encode(payload)));
  return `${payload}.${bytesToBase64Url(signature)}`;
}

export async function readActionPermit(
  token: string,
  key: Uint8Array,
  nowIso: string,
): Promise<ActionPermit | { error: "invalid" | "expired" }> {
  const [payload, signature] = token.split(".");
  if (!payload || !signature || token.split(".").length !== 2) return { error: "invalid" };
  const valid = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(key, ["verify"]),
    copyBytes(base64UrlToBytes(signature)),
    new TextEncoder().encode(payload),
  );
  if (!valid) return { error: "invalid" };
  const permit = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as ActionPermit;
  if (!permit.workspaceId || !permit.mailboxId || !permit.action || !permit.expiresAt || !Array.isArray(permit.messageIds)) {
    return { error: "invalid" };
  }
  if (Date.parse(permit.expiresAt) <= Date.parse(nowIso)) return { error: "expired" };
  return permit;
}

export function dryRunSenderRule(
  messages: readonly CleanupMessage[],
  rule: { sender: string; action: RuleAction },
): { dryRun: true; applied: false; matches: { id: string; subject: string }[] } {
  const needle = rule.sender.toLowerCase();
  const matches = messages
    .filter((message) => message.from.toLowerCase().includes(needle) && !isProtectedMessage(message.labelIds))
    .map((message) => ({ id: message.providerMessageId, subject: message.subject }));
  return { dryRun: true, applied: false, matches };
}

export function assertRuleApply(input: {
  action: string;
  confirm?: boolean;
  dryRun?: boolean;
}): { ok: true; action: RuleAction } | { ok: false; error: "trash_not_allowed" | "confirmation_required" } {
  if (input.action === "trash" || input.action === "delete") return { ok: false, error: "trash_not_allowed" };
  if (input.action !== "label" && input.action !== "move" && input.action !== "read" && input.action !== "archive") {
    return { ok: false, error: "trash_not_allowed" };
  }
  if (input.dryRun !== false || input.confirm !== true) return { ok: false, error: "confirmation_required" };
  return { ok: true, action: input.action };
}

export function providerDraftsFolderUrl(provider: "gmail" | "outlook"): string {
  return provider === "gmail" ? "https://mail.google.com/mail/u/0/#drafts" : "https://outlook.live.com/mail/0/drafts";
}

export const DRAFT_UNDO_SUPPORTED = false;
export const TRASH_UNDO_SUPPORTED = true;
export const ARCHIVE_UNDO_SUPPORTED = true;
