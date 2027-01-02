/** PROBE, never merged: an invented university as a real server, for the real package on a virtual PC. Listens until it is stopped. */
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { it } from "vitest";
import idpForm from "../../../../../packages/uni/fixtures/ilias-login/idp-form.html?raw";
import samlForm from "../../../../../packages/uni/fixtures/ilias-login/saml-post.html?raw";
import loginPage from "../../../../../packages/uni/fixtures/ilias-pages/ilias-login.html?raw";
import { route, type FakeIlias } from "../../../../../packages/uni/src/documents/fakeIlias";
import { containerPage, membershipsPage, type PageItem } from "../../../../../packages/uni/src/documents/testingPages";

const ILIAS = "https://ovidius.uni-tuebingen.de";
const IDP = "https://idp.uni-tuebingen.de/idp/profile/SAML2/Redirect/SSO";
const DATE = "12. Okt 2026, 09:31";
const MB = 1_000_000;
/** ref: [title, listed size, real bytes] */
const FILES: Record<string, [string, string, number]> = {
  "3001": ["Folien 1", "800 KB", 0.8 * MB],
  "3002": ["Folien 2", "4,0 MB", 4 * MB],
  "3003": ["Skript knapp darunter", "9,9 MB", 9.9 * MB],
  "3004": ["Scan knapp darueber", "10,5 MB", 10.5 * MB],
  "3005": ["Scan Lehrbuch", "24,0 MB", 24 * MB],
  ...(process.env.PROBE_MORE ? Object.fromEntries([12, 12.5, 13, 13.5, 14].map((mb, i) => [`300${i + 6}`, [`Zusatz ${i + 1}`, `${mb.toFixed(1).replace(".", ",")} MB`, mb * MB]])) : {}),
  "4001": ["Uebung 1", "2,0 MB", 2 * MB],
  "4002": ["Uebung 2", "6,0 MB", 6 * MB],
  "4003": ["Uebung 3", "6,0 MB", 6 * MB],
  "4004": ["Uebung 4", "6,0 MB", 6 * MB],
  "4005": ["Mitschrift gross", "18,0 MB", 18 * MB],
  "4006": ["Mitschrift sehr gross", "30,0 MB", 30 * MB],
};
const items = (from: string): PageItem[] =>
  Object.entries(FILES)
    .filter(([ref]) => ref.startsWith(from))
    .map(([ref, [title, size]]) => ({ ref, type: "file", title, props: ["pdf", size, DATE] }));

it.runIf(process.env.PROBE_UNI)("listens", { timeout: 0 }, async () => {
  const log = (line: object) => appendFileSync(process.env.PROBE_UNI ?? "", `${JSON.stringify({ t: new Date().toISOString(), ...line })}\n`);
  const ilias: FakeIlias = { pages: new Map(), files: new Map(), intercept: null, latencyMs: 0 };
  ilias.pages.set("memberships", membershipsPage([{ ref: "1000", type: "crs", title: "Probekurs A" }, { ref: "2000", type: "crs", title: "Probekurs B" }]));
  ilias.pages.set("1000", containerPage("1000", "crs", items("3")));
  ilias.pages.set("2000", containerPage("2000", "crs", items("4")));
  let rate = Number(process.env.PROBE_RATE ?? 3 * MB);
  const server = createServer(async (request, response) => {
    const url = (request.url ?? "").replace(/^\//, "https://");
    const send = (status: number, body: string, headers: Record<string, string> = {}) =>
      response.writeHead(status, { "content-type": "text/html; charset=utf-8", ...headers }).end(body);
    // The virtual PC slows the line for the change during a download.
    if (url.startsWith("https://rate/")) return (rate = Number(url.slice(13))), log({ rate }), send(200, "ok");
    if (!/^https:\/\/[\w.-]*uni-tuebingen\.de\//.test(url)) return send(404, "");
    const { host, pathname: path, searchParams } = new URL(url);
    const ref = searchParams.get("ref_id") ?? /\/(\d+)(?:\/download)?$/.exec(path)?.[1] ?? "";
    const to = (location: string, headers = {}) => send(302, "", { location, ...headers });
    if (host === "idp.uni-tuebingen.de") return log({ login: request.method }), send(200, request.method === "POST" ? samlForm : idpForm);
    if (host !== "ovidius.uni-tuebingen.de") return log({ other: host + path }), send(503, "");
    if (path === "/shib_login.php") return to(`${IDP}?execution=e1s1`);
    if (path === "/Shibboleth.sso/SAML2/POST") return to(`${ILIAS}/ilias.php?baseClass=ilDashboardGUI&cmd=show`, { "set-cookie": "sess=1; Path=/; Secure" });
    if (!(request.headers.cookie ?? "").includes("sess=1")) return log({ noSession: path }), send(200, loginPage);
    const file = FILES[ref];
    if (file && (searchParams.get("cmd") === "sendfile" || path.endsWith("/download"))) {
      const [title, , bytes] = file;
      let sent = 0;
      log({ file: title, start: true });
      response.on("close", () => log({ file: title, sent, whole: sent === bytes, ended: response.writableEnded }));
      response.writeHead(200, { "content-type": "application/pdf", "content-length": String(bytes), "content-disposition": `attachment; filename="${title}.pdf"` });
      const chunk = Buffer.alloc(200_000, `%PDF-1.4 ${ref} `);
      while (sent < bytes && !response.destroyed) {
        const part = chunk.subarray(0, Math.min(chunk.length, bytes - sent));
        response.write(part);
        sent += part.length;
        await sleep((part.length / rate) * 1000);
      }
      return void response.end();
    }
    const reply = route(ilias, { url, method: request.method ?? "GET", body: null, redirect: "manual", cookies: "", headers: {} });
    log({ page: path + (ref && ` ${ref}`) + ` ${searchParams.get("baseClass") ?? ""}`, status: reply.status ?? 200 });
    send(reply.status ?? 200, reply.body ?? "", reply.headers ?? {});
  });
  server.listen(8700, "0.0.0.0", () => log({ listening: true }));
  await new Promise(() => undefined);
});
