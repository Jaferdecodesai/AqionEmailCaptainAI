import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = "apps/web/dist";
const out = "workers/api/src/http/embedded-assets.json";

function contentTypeFor(path) {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  const types = {
    html: "text/html; charset=utf-8",
    js: "text/javascript; charset=utf-8",
    css: "text/css; charset=utf-8",
    svg: "image/svg+xml",
    json: "application/json; charset=utf-8",
    png: "image/png",
    webp: "image/webp",
    ico: "image/x-icon",
    txt: "text/plain; charset=utf-8",
  };
  return types[ext] ?? "application/octet-stream";
}

function cacheControlFor(path) {
  if (path === "/index.html" || path.endsWith(".html")) return "no-cache";
  if (path.startsWith("/assets/")) return "public, max-age=31536000, immutable";
  return "public, max-age=3600";
}

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) walk(abs, files);
    else files.push(abs);
  }
  return files;
}

const assets = {};
let bytes = 0;
for (const file of walk(root)) {
  const rel = `/${relative(root, file).split("\\").join("/")}`;
  const body = readFileSync(file, "utf8");
  bytes += Buffer.byteLength(body);
  assets[rel] = { body, contentType: contentTypeFor(rel), cacheControl: cacheControlFor(rel) };
}
writeFileSync(out, JSON.stringify(assets));
console.log(`embedded ${Object.keys(assets).length} files, ${bytes} bytes`);
