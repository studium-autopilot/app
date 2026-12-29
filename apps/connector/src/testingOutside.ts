/**
 * Test support, imported only by tests: the outside world the production Worker reaches (`outbound.ts`), served on this machine.
 * GitHub Pages serves the central data as published (`packages/demo/data/central-v1`, its manifest included), the
 * Studierendenwerk the demo's invented plans in the real feed's shape after `FEED_ANSWERS_AFTER_MS` (so a call can arrive while a
 * fetch runs, as on the real site) and its opening hours, claude.ai its client metadata document, Cloudflare's GraphQL Analytics API a quiet account
 * to a request with the test's token (the relay's hourly check, `analytics.ts`), and Google its attestation status list (150
 * invented serials, then 304 to a request that names its Last-Modified) and its root file as Google publishes it
 * (`attestStatus.ts`). APNs takes a push to an iPhone's address under an ES256 provider token; Google's token endpoint gives an
 * access token only for an assertion of the run's service account, which it checks as Google does (RS256 under that account's
 * key, its issuer, audience and scope), and FCM takes a message under that access token (`push/`). Every request is recorded;
 * any other one answers 502 and is listed in `unknown`, which a test expects to stay empty.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CENTRAL_BASE_URL, systemClock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { CANTEENS, MENSA_HOST } from "@studium-autopilot/uni";
import { GRAPHQL } from "./analytics";
import { FREE_LIMITS } from "./healthRules";
import { CLAUDE, claudeDocument } from "./testing";
import { analyticsAnswer } from "./testingAnalytics";
import { ROOT_URL, STATUS_URL } from "./attestStatus";

const CENTRAL_FILES = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "packages",
  "demo",
  "data",
  "central-v1",
);
const GOOGLE_ROOTS = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "packages",
  "connector",
  "src",
  "attest",
  "fixtures",
  "android",
  "roots.json",
);
const STATUS_MODIFIED = "Wed, 02 Dec 2026 19:48:00 GMT";
const STATUS_LIST = JSON.stringify({
  entries: Object.fromEntries(
    Array.from({ length: 150 }, (_, i) => [(0xbeef00 + i).toString(16), { status: "REVOKED" }]),
  ),
});
const FEED = new RegExp(`^https://${MENSA_HOST.replace(/\./g, "[.]")}/wp-json/mealplans/v1/canteens/(\\d+)[?]`);
const OPENING_HOURS = new Set(CANTEENS.map((canteen) => canteen.hoursSource.url));
export const FEED_ANSWERS_AFTER_MS = 1_000;
/** The analytics token and account the tests give the Worker: not secrets. */
export const ANALYTICS = {
  CF_ANALYTICS_TOKEN: "test-analytics-token-not-a-secret-00000",
  CF_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
} as const;
/** An iPhone's APNs address in production: the one push host answered here. */
const APNS_DEVICE = /^https:\/\/api\.push\.apple\.com\/3\/device\/[0-9a-f]{64}$/;
/** Google's token endpoint, and the run's service account, its Firebase project and where FCM takes that project's messages. */
export const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const ACCOUNT = { project_id: "test-project-1", client_email: "push@test-project-1.iam.gserviceaccount.com" } as const;
export const FCM_SEND = `https://fcm.googleapis.com/v1/projects/${ACCOUNT.project_id}/messages:send`;
const FCM_ACCESS = "test-access-token-not-a-secret";
const RS256 = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;

/** APNs secrets for the tests (`push/apns.ts`): a key made for the run, never a real one. */
export async function apnsSecrets(): Promise<{ APNS_KEY: string; APNS_KEY_ID: string; APNS_APP_ID: string }> {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
  return {
    APNS_KEY: `-----BEGIN PRIVATE KEY-----\n${der}\n-----END PRIVATE KEY-----\n`,
    APNS_KEY_ID: "TESTKEY123",
    APNS_APP_ID: "TESTTEAM12.io.github.pdotwalt.studiumautopilot",
  };
}

/** FCM's secret for the tests (`push/fcm.ts`): a service account with a key made for the run, never a real one, and its public half. */
export async function fcmSecrets(): Promise<{ secrets: { FCM_SERVICE_ACCOUNT: string }; publicKey: CryptoKey }> {
  const pair = (await crypto.subtle.generateKey(
    { ...RS256, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
  const account = {
    type: "service_account",
    ...ACCOUNT,
    private_key: `-----BEGIN PRIVATE KEY-----\n${der}\n-----END PRIVATE KEY-----\n`,
  };
  return { secrets: { FCM_SERVICE_ACCOUNT: JSON.stringify(account) }, publicKey: pair.publicKey };
}

/** Whether `form` asks a token for the service account whose public key is `account`, as Google's token endpoint checks it. */
async function grantable(form: URLSearchParams, account: CryptoKey | undefined): Promise<boolean> {
  const [header = "", body = "", signature = ""] = (form.get("assertion") ?? "").split(".");
  if (account === undefined || form.get("grant_type") !== "urn:ietf:params:oauth:grant-type:jwt-bearer") return false;
  if (
    !(await crypto.subtle.verify(
      RS256,
      account,
      Buffer.from(signature, "base64url"),
      new TextEncoder().encode(`${header}.${body}`),
    ))
  )
    return false;
  const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
  return (
    claims.iss === ACCOUNT.client_email &&
    claims.aud === GOOGLE_TOKEN &&
    claims.scope === "https://www.googleapis.com/auth/firebase.messaging"
  );
}

export interface Outside {
  /** Miniflare's `outboundService`: every `fetch` the Worker makes. */
  handle(request: Request): Promise<Response>;
  /** What was asked, in order: a feed by its number, anything else by its URL. */
  readonly requests: string[];
  /** Requests nothing here answers, as `<method> <url>`. */
  readonly unknown: string[];
  /** The pushes APNs and FCM took: the address and the payload. */
  readonly pushes: { url: string; payload: unknown }[];
}

/** `fcmAccount` is the public key of the service account Google's token endpoint knows (`fcmSecrets`); without it, it knows none. */
export function outside(fcmAccount?: CryptoKey): Outside {
  const requests: string[] = [];
  const unknown: string[] = [];
  const pushes: Outside["pushes"] = [];
  const studierendenwerk = createDemoTransport({ clock: systemClock });
  const json = (body: string | Uint8Array<ArrayBuffer>) =>
    new Response(body, { headers: { "content-type": "application/json" } });

  async function answer(request: Request): Promise<Response | null> {
    if (
      request.method === "POST" &&
      request.url === GRAPHQL &&
      request.headers.get("authorization") === `Bearer ${ANALYTICS.CF_ANALYTICS_TOKEN}`
    ) {
      requests.push(request.url);
      // A tenth of every free limit: nothing to brake or mail.
      const quiet = { ...FREE_LIMITS };
      for (const key of Object.keys(quiet) as (keyof typeof quiet)[]) quiet[key] = FREE_LIMITS[key] / 10;
      return json(JSON.stringify(analyticsAnswer(quiet)));
    }
    if (
      request.method === "POST" &&
      APNS_DEVICE.test(request.url) &&
      request.headers.get("authorization")?.startsWith("bearer ")
    ) {
      pushes.push({ url: request.url, payload: await request.json() });
      return new Response(null, { status: 200, headers: { "apns-id": "6e7b5a1c-0000-4000-8000-000000000000" } });
    }
    if (
      request.method === "POST" &&
      request.url === GOOGLE_TOKEN &&
      (await grantable(new URLSearchParams(await request.text()), fcmAccount))
    ) {
      requests.push(request.url);
      return json(JSON.stringify({ access_token: FCM_ACCESS, expires_in: 3_599, token_type: "Bearer" }));
    }
    if (
      request.method === "POST" &&
      request.url === FCM_SEND &&
      request.headers.get("authorization") === `Bearer ${FCM_ACCESS}`
    ) {
      pushes.push({ url: request.url, payload: await request.json() });
      return json(JSON.stringify({ name: `projects/${ACCOUNT.project_id}/messages/0:1` }));
    }
    if (request.method !== "GET") return null;
    const feed = FEED.exec(request.url)?.[1];
    if (feed !== undefined || OPENING_HOURS.has(request.url)) {
      requests.push(feed ?? request.url);
      if (feed !== undefined) await new Promise((resume) => setTimeout(resume, FEED_ANSWERS_AFTER_MS));
      const page = await studierendenwerk.text({
        url: request.url,
        method: "GET",
        headers: {},
        body: null,
        redirect: "manual",
        timeoutMs: 5_000,
        maxBytes: 2_000_000,
        signal: null,
      });
      return new Response(page.body, { status: page.status, headers: page.headers });
    }
    requests.push(request.url);
    if (request.url === STATUS_URL) {
      const since = request.headers.get("if-modified-since");
      return since === STATUS_MODIFIED
        ? new Response(null, { status: 304 })
        : new Response(STATUS_LIST, {
            headers: { "content-type": "application/json", "last-modified": STATUS_MODIFIED },
          });
    }
    if (request.url === ROOT_URL) return json(new Uint8Array(readFileSync(GOOGLE_ROOTS)));
    if (request.url === CLAUDE) {
      const document = claudeDocument();
      return document.kind === "ok" ? json(document.body) : null;
    }
    const central = request.url.startsWith(CENTRAL_BASE_URL)
      ? /^([a-z]+\.json)(?:\?|$)/.exec(request.url.slice(CENTRAL_BASE_URL.length))?.[1]
      : undefined;
    if (central !== undefined && existsSync(join(CENTRAL_FILES, central)))
      return json(new Uint8Array(readFileSync(join(CENTRAL_FILES, central))));
    return null;
  }

  return {
    requests,
    unknown,
    pushes,
    async handle(request) {
      const answered = await answer(request);
      if (answered) return answered;
      unknown.push(`${request.method} ${request.url}`);
      return new Response("no stub for this request", { status: 502 });
    },
  };
}
