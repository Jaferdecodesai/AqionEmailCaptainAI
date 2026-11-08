export type EmbeddedAsset = {
  body: string;
  contentType: string;
  cacheControl: string;
};

const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  svg: "image/svg+xml",
  json: "application/json; charset=utf-8",
  png: "image/png",
  webp: "image/webp",
  ico: "image/x-icon",
  txt: "text/plain; charset=utf-8",
};

export function contentTypeFor(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return TYPES[ext] ?? "application/octet-stream";
}

export function cacheControlFor(path: string): string {
  if (path === "/index.html" || path.endsWith(".html")) return "no-cache";
  if (path.startsWith("/assets/")) return "public, max-age=31536000, immutable";
  return "public, max-age=3600";
}

export function resolveAsset(
  pathname: string,
  assets: Record<string, EmbeddedAsset>,
): { status: number; body: string; contentType: string; cacheControl: string } | null {
  if (pathname === "/api" || pathname.startsWith("/api/")) return null;
  let path = pathname.split("?")[0] || "/";
  try {
    path = decodeURIComponent(path);
  } catch {
    return { status: 400, body: "Bad path", contentType: "text/plain; charset=utf-8", cacheControl: "no-store" };
  }
  if (path.includes("\0") || path.split("/").includes("..")) {
    return { status: 400, body: "Bad path", contentType: "text/plain; charset=utf-8", cacheControl: "no-store" };
  }
  const key = path === "/" ? "/index.html" : path;
  const exact = assets[key];
  if (exact) return { status: 200, body: exact.body, contentType: exact.contentType, cacheControl: exact.cacheControl };
  if (/\.[a-z0-9]+$/i.test(key)) {
    return { status: 404, body: "Not found", contentType: "text/plain; charset=utf-8", cacheControl: "no-store" };
  }
  const index = assets["/index.html"];
  if (!index) return { status: 404, body: "Not found", contentType: "text/plain; charset=utf-8", cacheControl: "no-store" };
  return { status: 200, body: index.body, contentType: index.contentType, cacheControl: "no-cache" };
}

export function assetResponse(
  resolved: { status: number; body: string; contentType: string; cacheControl: string },
): Response {
  return new Response(resolved.body, {
    status: resolved.status,
    headers: {
      "content-type": resolved.contentType,
      "cache-control": resolved.cacheControl,
      "x-content-type-options": "nosniff",
    },
  });
}
