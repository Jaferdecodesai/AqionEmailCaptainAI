export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function assertProviderUrlAllowed(url: string): void {
  const path = new URL(url).pathname.toLowerCase();
  if (path.endsWith("/send") || path.includes("/sendmail")) {
    throw new Error("provider send url is forbidden");
  }
}
