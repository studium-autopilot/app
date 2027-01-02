// A WebDAV server as a student runs one (rclone's answers), over HTTPS, with a second door for the probe's questions. Demo data only.
import { createHash } from "node:crypto"; import { readFileSync } from "node:fs"; import { createServer } from "node:https"; import { createSecureContext } from "node:tls"; import { createServer as plain } from "node:http";
const files = new Map(), dirs = new Set(), log = [], logins = new Set(); let cut = null, slow = 0;
for (const h of ["dav.example.org/ablage/", "other.example.org/neu/"]) dirs.add(h);
const good = "Basic " + Buffer.from("student:app-passwort").toString("base64");
createServer({ key: readFileSync("cert/key.pem"), cert: readFileSync("cert/cert.pem"), SNICallback: (h, done) => (h.startsWith("fremd") && log.push(`TLS hello for ${h}`), done(null, h.startsWith("fremd") ? createSecureContext({ key: readFileSync("cert/fremd.key"), cert: readFileSync("cert/fremd.pem") }) : undefined)) }, (q, s) => {
  const path = q.headers.host.replace(/:\d+$/, "") + q.url, parts = []; log.push(`${q.method} ${path}`); logins.add(Buffer.from((q.headers.authorization ?? "").slice(6), "base64").toString());
  const end = (c, b = "", h = {}) => s.writeHead(c, h).end(b); const parent = path.replace(/[^/]+\/?$/, "");
  q.on("error", () => 0); q.on("data", (d) => { parts.push(d); if (cut === "upload" && q.method === "PUT" && path.includes("/blobs/")) { cut = null; files.set(path, Buffer.concat(parts).subarray(0, 5)); log.push(`CUT ${path}`); q.socket.destroy(); } });
  q.on("end", () => setTimeout(() => {
    if (path.startsWith("dav.example.org/umgezogen/")) return end(301, "", { location: "https://other.example.org/neu/" + path.slice(26) });
    if (q.headers.authorization !== good) return end(401);
    const body = Buffer.concat(parts);
    if (q.method === "MKCOL") return dirs.has(path) ? end(405) : dirs.has(parent) ? (dirs.add(path), end(201)) : end(409);
    if (q.method === "PUT") { if (!dirs.has(parent)) return end(409); const had = files.has(path); files.set(path, body); return end(had ? 204 : 201); }
    if (q.method === "HEAD") return files.has(path) ? end(200, "", { "content-length": files.get(path).length }) : end(dirs.has(path) ? 200 : 404);
    if (q.method === "GET") return files.has(path) ? end(200, files.get(path)) : end(404);
    if (q.method === "DELETE") { if (files.delete(path)) return end(204); if (!dirs.has(path)) return end(404); for (const k of [...files.keys()]) if (k.startsWith(path)) files.delete(k); for (const k of [...dirs]) if (k.startsWith(path)) dirs.delete(k); return end(204); }
    end(405);
  }, q.method === "PUT" ? slow : 0));
}).on("tlsClientError", (e, t) => log.push(`TLS broken off: ${e.code}`)).listen(443, "127.0.0.1", () => console.log("up"));
plain((q, s) => { const u = new URL(q.url, "http://x"); if (u.pathname === "/cut") cut = "upload"; if (u.pathname === "/slow") slow = Number(u.search.slice(1));
  s.end(JSON.stringify({ log, logins: [...logins], files: Object.fromEntries([...files].map(([k, v]) => [k, { size: v.length, sha: createHash("sha256").update(v).digest("hex"), ...(k.endsWith("manifest.json") ? { text: v.toString() } : {}) }])) })); }).listen(8099, "127.0.0.1");
