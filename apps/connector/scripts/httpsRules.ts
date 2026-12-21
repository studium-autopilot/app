/**
 * What step 5 of `deploy-phase3.sh` asks the address, and what the answers must be, so that a deploy proves "HTTPS only"
 * (docs/connector.md › HTTPS only) on the live Worker: `address-wait.mjs` waits until `arrival` has said three times in a row
 * that a version serving HTTPS only answers, `https-check.mjs` sends the requests, `judge` reads the answers, and
 * `src/httpsRules.test.ts` holds the production Worker to them. Every value sent is invented and the client unknown, so nothing
 * is fetched, and D1 is neither written nor read. Node strips the types when those scripts import this file.
 */

/**
 * How a visitor reaches the Worker: the address itself, plain HTTP (any port), or HTTPS anywhere else (one of Cloudflare's
 * other ports, or the host's fully qualified form with a trailing dot).
 */
export type Role = "canonical" | "http" | "other-https";

export interface Probe {
  method: "GET" | "POST";
  path: string;
  headers: Record<string, string>;
  body?: string;
}

/** An answer as the check saw it: `error` when none came. */
export interface Answer {
  status: number;
  location: string | null;
  hsts: string | null;
  body: string;
  error?: string;
}

const METADATA = "/.well-known/oauth-authorization-server";
const AUTHORIZE =
  "/authorize?response_type=code&client_id=https%3A%2F%2Ftool.example%2Fclient.json&state=invented-state&code_challenge=invented-challenge-invented-challenge-12345&code_challenge_method=S256";
const YEAR = 365 * 24 * 3600;

/** The requests each role gets. */
export function probes(role: Role): Probe[] {
  const get = (path: string, headers: Record<string, string> = {}): Probe => ({ method: "GET", path, headers });
  const token: Probe = {
    method: "POST",
    path: "/token",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=refresh_token&refresh_token=invented.refresh-token&client_id=c_invented",
  };
  if (role === "canonical") return [get(METADATA)];
  if (role === "other-https") return [get(METADATA), token];
  return [get(METADATA), get(AUTHORIZE), get("/v1/link", { authorization: "Bearer invented.credential" }), token];
}

const yearWithSubdomains = (hsts: string | null) =>
  hsts !== null && /\bincludeSubDomains\b/i.test(hsts) && Number(/max-age=(\d+)/i.exec(hsts)?.[1] ?? 0) >= YEAR;

/** A string field of a JSON body, or null. */
function field(body: string, name: string): string | null {
  try {
    const value: unknown = (JSON.parse(body) as Record<string, unknown>)[name];
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

/** Where step 5's wait for the address stands after one answer to `METADATA` at `origin`. */
export type Arrival = { kind: "arrived" } | { kind: "refused" } | { kind: "waiting"; last: string };

/** The path step 5's wait asks. */
export const ARRIVAL_PATH = METADATA;

/**
 * Whether the address at `origin` answers as a version that serves HTTPS only: its metadata names `origin` as the issuer and,
 * over HTTPS, carries HSTS of a year, which only such a version sends (those before 22.11.2026 gave the same issuer without it;
 * since then the version before a deploy sends it too). `refused` when the address turns itself away as plain HTTP (403
 * `https_required`): a scheme header Cloudflare sends otherwise than documented, so no client gets in until the previous
 * version is back, and waiting changes nothing.
 * Anything else (the zone's parking, a certificate not yet issued, the version before, 503 without PEPPER) is still `waiting`.
 */
export function arrival(origin: string, answer: Answer): Arrival {
  if (answer.error !== undefined) return { kind: "waiting", last: answer.error };
  if (answer.status === 403 && field(answer.body, "error") === "https_required") return { kind: "refused" };
  const issuer = answer.status === 200 ? field(answer.body, "issuer") : null;
  const last = `HTTP ${answer.status}${issuer === null ? "" : `, issuer ${issuer}`}`;
  if (issuer !== origin) return { kind: "waiting", last };
  if (origin.startsWith("https:") && !yearWithSubdomains(answer.hsts))
    return { kind: "waiting", last: `${last}, no HSTS of a year with includeSubDomains` };
  return { kind: "arrived" };
}

/** What is wrong with `answer` to `probe` for `role` on `host`, or null. */
export function judge(host: string, role: Role, probe: Probe, answer: Answer): string | null {
  const at = `${role} ${probe.method} ${probe.path.split("?")[0]}`;
  if (answer.error !== undefined) return `${at}: no answer (${answer.error})`;
  if (role === "http" && answer.hsts !== null) return `${at}: HSTS over plain HTTP`;
  if (role !== "http" && !yearWithSubdomains(answer.hsts))
    return `${at}: no HSTS of a year with includeSubDomains (${answer.hsts ?? "none"})`;
  if (role === "canonical") {
    if (answer.status !== 200) return `${at}: HTTP ${answer.status}, not served`;
    const issuer = field(answer.body, "issuer");
    return issuer === `https://${host}` ? null : `${at}: issuer ${issuer ?? "missing"}, not https://${host}`;
  }
  if (probe.method === "GET" && probe.headers.authorization === undefined) {
    if (answer.status !== 301) return `${at}: HTTP ${answer.status}, not redirected`;
    if (answer.location !== `https://${host}${probe.path}`)
      return `${at}: redirected to ${answer.location ?? "nowhere"}, not the same path on https://${host}`;
    return answer.body === "" ? null : `${at}: a redirect with a body`;
  }
  if (answer.status !== 403 || answer.location !== null)
    return `${at}: HTTP ${answer.status}${answer.location ? ` to ${answer.location}` : ""}, not refused`;
  return field(answer.body, "error") === "https_required" ? null : `${at}: refused without https_required`;
}
