import { assetResponse, resolveAsset, type EmbeddedAsset } from "./assets";

export async function dispatchRequest(
  request: Request,
  api: { fetch(request: Request): Promise<Response> | Response },
  assets: Record<string, EmbeddedAsset>,
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    return api.fetch(request);
  }
  const asset = resolveAsset(url.pathname, assets);
  if (!asset) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  return assetResponse(asset);
}
