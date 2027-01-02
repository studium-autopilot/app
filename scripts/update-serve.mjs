#!/usr/bin/env node
// Serves an update site's public folder (scripts/update-site.mjs) the way Cloudflare Pages serves it: each file at its path, with
// the headers `_headers` gives that path (the manifest's signature among them), so a site can be checked or used before a deploy:
//
//   node scripts/update-serve.mjs <public dir> [--port <n>]       until stopped, on 127.0.0.1 (default port 8787; an emulator
//                                                                 reaches it as 10.0.2.2)
//   node scripts/update-serve.mjs <public dir> --check <ios|android|windows> <runtime> <update id> <app dir>
//                                                                 on a free port, runs scripts/update-check.mjs against it once
//                                                                 and exits with its code (release.sh update --dry-run)
//
// Only the exact paths `_headers` names get its headers, the only rules update-site.mjs writes; `_headers` itself is not served,
// as on Pages. Nothing outside the folder is served.
import { execFile } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, posix, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const TYPES = {
  ".json": "application/json",
  ".hbc": "application/octet-stream",
  ".png": "image/png",
  ".js": "application/javascript",
};

/** `_headers`' rules: path → [name, value][]. */
export function parseHeaders(text) {
  const rules = new Map();
  let path;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(line)) {
      path = line.trim();
      rules.set(path, []);
    } else if (path !== undefined) {
      const at = line.indexOf(":");
      if (at > 0) rules.get(path).push([line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim()]);
    }
  }
  return rules;
}

/** A server of `root` (not yet listening). `_headers` is read per request, so a site changed underneath is served as it is. */
export function siteServer(root) {
  const base = resolve(root);
  return createServer((request, response) => {
    let path;
    try {
      path = decodeURIComponent(new URL(request.url ?? "/", "http://site").pathname);
    } catch {
      return response.writeHead(400, { "content-type": "text/plain" }).end("bad request"); // a stray % that decodes to nothing
    }
    // `_headers` in any spelling the file system may take for it (`//_headers`, `/x/../_HEADERS` on Windows) is never served.
    const normal = posix.normalize(path.replaceAll("\\", "/"));
    const file = resolve(join(base, path));
    if (normal.toLowerCase() === "/_headers" || file.toLowerCase() === join(base, "_headers").toLowerCase()) {
      return response.writeHead(404, { "content-type": "text/plain" }).end("not found");
    }
    if (!file.startsWith(base + sep) || !existsSync(file) || !statSync(file).isFile()) {
      return response.writeHead(404, { "content-type": "text/plain" }).end("not found");
    }
    const headers = { "content-type": TYPES[extname(file)] ?? "application/octet-stream" };
    const rulesFile = join(base, "_headers");
    const rules = existsSync(rulesFile) ? parseHeaders(readFileSync(rulesFile, "utf8")) : new Map();
    for (const [name, value] of rules.get(path) ?? []) headers[name] = value;
    response.writeHead(200, headers).end(readFileSync(file));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [root, option, ...rest] = process.argv.slice(2);
  const usage = () => {
    console.error(
      "usage: update-serve.mjs <public dir> [--port <n>] | <public dir> --check <ios|android|windows> <runtime> <update id> <app dir>",
    );
    process.exit(2);
  };
  if (!root || !existsSync(root)) usage();
  const server = siteServer(root);
  if (option === "--check") {
    const [platform, runtime, id, appDir] = rest;
    if (!appDir) usage();
    server.listen(0, "127.0.0.1", () => {
      const url = `http://127.0.0.1:${server.address().port}/runtime-${runtime}/manifest.json`;
      const check = fileURLToPath(new URL("update-check.mjs", import.meta.url));
      execFile(
        process.execPath,
        [check, "--platform", platform, url, id, appDir],
        { encoding: "utf8" },
        (error, stdout, stderr) => {
          process.stdout.write(stdout);
          process.stderr.write(stderr);
          server.close();
          process.exitCode = !error ? 0 : typeof error.code === "number" ? error.code : 1;
        },
      );
    });
  } else {
    if (option !== undefined && (option !== "--port" || !/^[0-9]+$/.test(rest[0] ?? "") || rest.length !== 1)) usage();
    const port = option === "--port" ? Number(rest[0]) : 8787;
    server.listen(port, "127.0.0.1", () =>
      console.log(`serving ${resolve(root)} at http://127.0.0.1:${port}/ (Ctrl+C stops)`),
    );
  }
}
