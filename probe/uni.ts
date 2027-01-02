// The invented university as the main process's `fetch`: any "zx…" account is its one student. `mode` says how the IdP answers the password.
import { createDemoTransport } from "../packages/demo/src/index";
const university = createDemoTransport({ clock: { now: () => Date.now() }, documentRevision: process.env.PART === "rule" ? 1 : 2 });
const CONSENT = '<html><body><form id="attributeRelease" action="/idp/x" method="post"><input type="radio" name="_shib_idp_consentOptions" value="x"></form></body></html>';
const REJECTED = '<html><body><form action="/idp/profile/SAML2/Redirect/SSO?execution=e1s2" method="post"><p class="form-element form-error">The username or password you entered was incorrect.</p><input name="j_username"><input name="j_password" type="password"></form></body></html>';
const state = { mode: "ok" as "ok" | "consent" | "rejected", passwords: [] as string[], last: 0, trace: [] as string[], count: 0 };
const g = globalThis as any;
// The Postfach dials the real mail server by itself: no connection leaves this process, each attempt is only noted.
const net = process.getBuiltinModule("node:net") as any;
g.saDialled = [] as string[];
const OWN = /^(?:dav|other|fremd)\.example\.org$/;
const realConnect = net.Socket.prototype.connect, realFetch = g.fetch;
net.Socket.prototype.connect = function (this: any, ...args: any[]) {
  const to = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (OWN.test(to?.host ?? "")) return realConnect.apply(this, args);
  g.saDialled.push(`${to?.host ?? "?"}:${to?.port ?? "?"}`);
  process.nextTick(() => this.destroy(Object.assign(new Error("offline"), { code: "ENETUNREACH" })));
  return this;
};
g.saUni = state;
g.fetch = async (input: unknown, init: any = {}) => {
  const url = String(input);
  if (OWN.test(new URL(url).hostname)) return realFetch(input, init);
  const body = init.body == null ? null : String(init.body);
  if (!/\/\/[a-z.-]*uni-tuebingen\.de\//.test(url)) throw new TypeError("offline");
  if (body?.includes("j_password=") || body?.includes("asdf=")) {
    state.passwords.push(`${new URL(url).host} ${state.mode}`);
    if (url.includes("idp.") && state.mode !== "ok") return Object.defineProperty(new Response(state.mode === "consent" ? CONSENT : REJECTED, { headers: { "content-type": "text/html; charset=utf-8" } }), "url", { value: url });
  }
  state.last = Date.now();
  const destination = `a${state.count++}`;
  const answer = await university.download({ url, method: init.method ?? "GET", headers: {}, body: body?.replace(/\b(j_username|asdf)=zx[a-z0-9]+/g, "$1=demo") ?? null, redirect: "manual", timeoutMs: 60_000, maxBytes: 50_000_000, signal: null, destination } as never);
  const bytes = university.files.get(destination)!;
  (university.files as Map<string, Uint8Array>).delete(destination);
  if (/shib|idp\.|login|alma/.test(url)) state.trace.push(`${init.method ?? "GET"} ${url.slice(8, 80)} ${answer.status}`);
  return Object.defineProperty(new Response(bytes.length && answer.status !== 302 ? (bytes as BodyInit) : null, { status: answer.status, headers: answer.headers }), "url", { value: answer.url });
};
// From here on ILIAS has a new version of one file.
g.saNext = () => university.publishNewVersions();
g.saForget = () => university.clearCookies(["ovidius.uni-tuebingen.de", "idp.uni-tuebingen.de", "alma.uni-tuebingen.de"]);
// The test's own authority, trusted only once the probe says so: before, its certificate is one nobody knows.
g.saTrust = (pem: string) => { const tls = process.getBuiltinModule("node:tls") as any; tls.setDefaultCACertificates([...tls.getCACertificates("default"), pem]); };
