/**
 * The Worker around the connector package: `Request` to `HttpRequest` (bodies read up to a cap, the snapshot upload as bytes),
 * D1, WebCrypto, the pages, the outbound fetches, the log, the alert mail and the crons. It decides nothing about the connector:
 * every rule is in `packages/connector`. What it decides is the transport: only HTTPS to the default port is served, with HSTS
 * (`https.ts`). Without a 32-byte `PEPPER` secret it serves nothing (503): pairing codes would be guessable offline.
 */
import {
  createConnector,
  MAX_REQUEST_BYTES,
  MAX_SEALED_FILE_BYTES,
  MAX_SNAPSHOT_BYTES,
  MAX_TEXT_PACK_BYTES,
  OPEN_LINKS_PER_DAY,
  openAttester,
  webPlatform,
  type Alert,
  type CentralSource,
  type Connector,
  type HttpRequest,
  type HttpResponse,
  type LogEntry,
  type MensaSource,
  type WebGlobals,
} from "@studium-autopilot/connector";
import { systemClock } from "@studium-autopilot/core";
import { SYNC_PREFIX } from "@studium-autopilot/relay/server";
import { runHealthCheck } from "./alertCheck";
import { d1AlertGate } from "./alertGate";
import { alertOutbox, recipientOf, type AlertOutbox, type MailDeps, type SendEmail } from "./alertMail";
import { appLinkFile } from "./appLinks";
import { ANDROID_KEY, APP_ATTEST, attestersOf, checkedRegistry, type AttestationKind, type Switched } from "./attesters";
import { runStatusCron } from "./attestStatus";
import { d1Store, type D1Database } from "./d1Store";
import type { Finding } from "./healthRules";
import { httpsGate, withHsts } from "./https";
import { withTimeout } from "./timeout";
import { metadataFetcher, readCapped } from "./outbound";
import { openSwitchesOf } from "./openSwitches";
import { filePusher, type PushEnv } from "./push/pusher";
import { renderPage } from "./pages";
import type { R2BucketLike } from "./r2Text";
import { relayMount, type RelayEnv } from "./relayMount";

/** The connector's bindings, and the sync relay's (`relayMount.ts`), whose switch `SYNC_RELAY` is off unless set to `on`. */
export interface Env extends RelayEnv, PushEnv {
  DB: D1Database;
  /** base64url of 32 random bytes; a Worker secret in production. */
  PEPPER?: string;
  /** The invite that creates a link: base64url of 32 random bytes, a Worker secret in production; never in the app's bundle. */
  INVITE?: string;
  /** Email Routing's `send_email` binding, which sends only from the connector's own address (wrangler.toml). */
  ALERT_MAIL?: SendEmail;
  /** Philip's address for the alert mail, a Worker secret (never in the repo); Email Routing mails only addresses he verified. */
  ALERT_TO?: string;
  /** The deployed version (wrangler.toml's `version_metadata`), for the `ready` mail. */
  CF_VERSION_METADATA?: { id: string };
  /**
   * `<team id>.<bundle id>` of the app whose App Attest keys make a link or a space without the invite, the switch of kind
   * `app-attest` (`attesters.ts`); unset or malformed, App Attest is off, malformed with the alert `app_attest_invalid`.
   */
  APP_ATTEST_APP_ID?: string;
  /**
   * `<package>:<sha256 of the signing certificate>[,<sha256>]` of the Android app whose hardware-backed keys make a link or a space
   * without the invite, the switch of kind `android-key` (`attesters.ts`); unset or malformed, it is off, malformed with the alert
   * `android_key_invalid`. A Worker secret, as `APP_ATTEST_APP_ID`.
   */
  ANDROID_KEY_APP?: string;
  /**
   * `on`: the consent page offers "In der App bestätigen" (docs/connector.md › Approving in the app); anything else, the code alone.
   * A Worker secret, so it turns without a deploy; on only once the App Store and Play carry the build that answers it.
   */
  APPROVE_IN_APP?: string;
  /**
   * The R2 bucket of the text packs (docs/connector.md › Document text), created with `--jurisdiction eu`; the files an assistant
   * asks for keep their copies there too, under `file/` (› Files). Absent (R2 not enabled on the account), the Worker keeps
   * neither: `PUT /v1/text` answers 503 `text_off`, the file routes `files_off`, and no link gets the text tools or `get_document`.
   */
  TEXT?: R2BucketLike;
}

/** What `waitUntil` the Worker needs from its context: Cloudflare's `ExecutionContext`, absent where a test leaves it out. */
export interface WaitUntil {
  waitUntil(promise: Promise<unknown>): void;
}

export interface Sources {
  central: CentralSource;
  mensa: MensaSource;
}

/** A route the entry handles before the connector (dev mode's demo token); null passes the request on. */
export type Route = (request: HttpRequest, env: Env) => Promise<HttpResponse | null>;

export const VERSION = "0.3.0";
/** `wrangler.toml`'s crons: the janitor daily; the status list's own (`attestStatus.ts`); every other one sweeps hourly. */
export const DAILY_CRON = "17 3 * * *";
/** Google's attestation status list, four times a day, alone in its invocation (`attestStatus.ts`). */
export const STATUS_CRON = "29 */6 * * *";
export const platform = webPlatform(globalThis as unknown as WebGlobals);
export const log = (entry: LogEntry | Record<string, unknown>) => console.log(JSON.stringify(entry));

function pepperOf(env: Env): Uint8Array | null {
  const text = env.PEPPER ?? "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(text)) return null;
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "=");
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** The invite when it is 32 bytes as base64url, else null: then no link can be made (each refusal logs `invite_unset`). */
const inviteOf = (env: Env): string | null => (/^[A-Za-z0-9_-]{43}$/.test(env.INVITE ?? "") ? (env.INVITE as string) : null);

/** The attestation kinds the Worker knows, each behind its own switch (`attesters.ts`). */
export const ATTESTATION_KINDS: readonly AttestationKind<Env>[] = [APP_ATTEST, ANDROID_KEY];

/** The requests that ask a creation gate (a link's or a space's challenge and creation): they see the kinds usable now. */
const GATE_PATHS = new Set(["/v1/link/challenge", "/v1/link", `${SYNC_PREFIX}challenge`, `${SYNC_PREFIX}space`]);

/** An answer written in parts (one that carries a file, `rpcFileResult`): each part as it is, never joined into one string. */
function partsBody(parts: readonly (string | Uint8Array)[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let at = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      const part = parts[at++];
      if (part === undefined) controller.close();
      else controller.enqueue(typeof part === "string" ? encoder.encode(part) : part);
    },
  });
}

const toResponse = (answer: HttpResponse) =>
  new Response(answer.parts ? partsBody(answer.parts) : answer.body === "" ? null : answer.body, { status: answer.status, headers: answer.headers });

/** The uploads whose body is handed on unread: the text pack and a file a device sends, each with its cap. */
const passedCap = (method: string, path: string): number | null =>
  method !== "PUT" ? null : path === "/v1/text" ? MAX_TEXT_PACK_BYTES : /^\/v1\/files\/[A-Za-z0-9_-]{22}$/.test(path) ? MAX_SEALED_FILE_BYTES : null;

/**
 * The text pack's or a file's body, never read here: handed on as the stream it is when it declares a length within the cap (the
 * store writes it to R2 as it arrives), else left unread and refused by the connector by its declared length.
 */
function passedRequest(request: Request, max: number): HttpRequest {
  const declared = request.headers.get("content-length");
  const length = declared !== null && /^\d{1,12}$/.test(declared.trim()) ? Number(declared) : null;
  const address = request.headers.get("cf-connecting-ip");
  return {
    method: request.method,
    url: request.url,
    header: (name) => request.headers.get(name),
    body: "",
    ...(length !== null && length <= max && request.body !== null ? { passed: { length, stream: request.body } } : {}),
    ...(address ? { address } : {}),
  };
}

async function toHttpRequest(request: Request): Promise<HttpRequest | Response> {
  const path = new URL(request.url).pathname;
  const passed = passedCap(request.method, path);
  if (passed !== null) return passedRequest(request, passed);
  const upload = request.method === "PUT" && path === "/v1/snapshot";
  const max = upload ? MAX_SNAPSHOT_BYTES : MAX_REQUEST_BYTES;
  const body = request.method === "GET" || request.method === "HEAD" ? new Uint8Array() : await readCapped(request, max);
  if (body === null) return Response.json({ error: "too_large" }, { status: 413 });
  const address = request.headers.get("cf-connecting-ip");
  return {
    method: request.method,
    url: request.url,
    header: (name) => request.headers.get(name),
    body: upload ? "" : new TextDecoder().decode(body),
    ...(upload ? { bytes: body } : {}),
    ...(address ? { address } : {}),
  };
}

/** A connector's alert as the mail names it: its kind and numbers. */
const findingOf = ({ alert, ...facts }: Alert): Finding => ({ name: alert, ...facts });

/**
 * How long the cron's health check waits for the relay's findings (after the relay's janitor): its D1 and Cloudflare's analytics
 * (10 s of its own, `ANALYTICS_TIMEOUT_MS`), well inside a cron's 15 minutes. Past it the check mails without them.
 */
export const RELAY_FINDINGS_MS = 30_000;

export function createWorker(
  sourcesFor: (env: Env) => Sources,
  route?: Route,
  options: { relayFindingsMs?: number; attestationKinds?: readonly AttestationKind<Env>[] } = {},
) {
  // One reading of the switches per environment, so the link gate and the relay's creation hold the same attesters.
  const registry = checkedRegistry(options.attestationKinds ?? ATTESTATION_KINDS);
  const switches = new WeakMap<Env, Switched>();
  const switchesOf = (env: Env) => {
    let read = switches.get(env);
    if (!read) {
      read = attestersOf(registry, env, platform);
      switches.set(env, read);
    }
    return read;
  };
  const mails = new WeakMap<Env, { deps: MailDeps; outbox: AlertOutbox }>();
  const mailOf = (env: Env) => {
    let mail = mails.get(env);
    if (!mail) {
      const deps: MailDeps = { gate: d1AlertGate(env.DB), mailer: env.ALERT_MAIL ?? null, to: recipientOf(env.ALERT_TO), log };
      mail = { deps, outbox: alertOutbox(deps) };
      mails.set(env, mail);
    }
    return mail;
  };
  const note = (env: Env, finding: Finding) => mailOf(env).outbox.note(finding, systemClock.now());
  // A brake step an isolate of the relay sets is logged as an alert line and mailed like the connector's.
  const relayAlert = (env: Env, finding: Finding) => (log({ alert: finding.name, step: finding.step }), note(env, finding));
  const relay = relayMount<Env>({ platform, pepperOf, inviteOf, attestersOf: (env) => switchesOf(env).attesters, openOf: (env) => openSwitchesOf(env).space, log, alert: relayAlert });

  const connectors = new WeakMap<Env, Connector | null>();
  const connectorOf = (env: Env): Connector | null => {
    if (!connectors.has(env)) {
      const pepper = pepperOf(env);
      const metadata = metadataFetcher((input, init) => fetch(input, init));
      const alert = (line: Alert) => (log(line), note(env, findingOf(line)));
      const { attesters, invalid } = switchesOf(env);
      const open = openSwitchesOf(env);
      const openLink = open.link ? { openLink: { attester: openAttester(platform, open.link), perDay: OPEN_LINKS_PER_DAY } } : {};
      // Once per isolate, at its first request: the mail's gate keeps it to one a UTC day.
      for (const name of env.DB ? [...invalid, ...open.invalid] : []) {
        log({ alert: name });
        note(env, { name });
      }
      connectors.set(
        env,
        pepper && env.DB
          ? createConnector({
              store: d1Store(env.DB, env.TEXT),
              platform,
              clock: systemClock,
              pepper,
              invite: inviteOf(env),
              attesters,
              ...openLink,
              approveInApp: env.APPROVE_IN_APP === "on",
              metadata,
              renderPage,
              ...sourcesFor(env),
              version: VERSION,
              log,
              alert,
              // `get_document` waits for the device on the Worker's timers, which cost no CPU; the senders take their secrets
              // at the first push that needs them (`push/`).
              files: {
                sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
                pusher: filePusher(env, { fetch: (input, init) => fetch(input, init), now: () => systemClock.now(), alert }),
              },
            })
          : null,
      );
    }
    return connectors.get(env) ?? null;
  };

  async function serve(request: Request, env: Env): Promise<Response> {
    const connector = connectorOf(env);
    if (connector === null) {
      if (env.DB) note(env, { name: "pepper_unset" });
      return Response.json({ error: "not_configured" }, { status: 503 });
    }
    const incoming = await toHttpRequest(request);
    if (incoming instanceof Response) return incoming;
    return toResponse((route ? await route(incoming, env) : null) ?? (await connector.fetch(incoming)));
  }

  return {
    /** `context` is always there on Workers; tests may leave it out. */
    async fetch(request: Request, env: Env, context?: WaitUntil): Promise<Response> {
      // First, before the body is read or D1 is asked: plain HTTP and the other ports end here.
      const gate = httpsGate(request);
      if (gate.kind === "answered") return gate.response;
      // The files that hand `/approve/*` to the app (`appLinks.ts`): from the environment alone, before anything else is asked.
      const linked = appLinkFile(request, env);
      if (linked) return gate.hsts ? withHsts(linked) : linked;
      // A gate's request sees the kinds usable now: one D1 read per isolate an hour, and only while such a kind is switched on.
      // Under waitUntil, so a client that goes can't cancel the status read other requests share (`STATUS_READ_MS`).
      if (request.method === "POST" && GATE_PATHS.has(new URL(request.url).pathname)) {
        const refreshed = switchesOf(env).refresh(systemClock.now());
        context?.waitUntil(refreshed.catch(() => undefined));
        await refreshed.catch(() => undefined);
      }
      // The sync relay's paths, while its switch is on: its own routes, which read no body before they need it (a PUT's never).
      if (relay.handles(request, env)) {
        // The relay settles its counts under waitUntil, after its answer; a brake step that sets is mailed once that work ends.
        const { outbox } = mailOf(env);
        const mailAfter = (promise: Promise<unknown>) => promise.catch(() => undefined).then(() => (outbox.pending() ? outbox.flush(systemClock.now()) : undefined));
        const relayed = relay.fetch(request, env, context && { waitUntil: (promise) => context.waitUntil(mailAfter(promise)) });
        context?.waitUntil(relayed.catch(() => undefined));
        const answer = await relayed;
        // The request's own alerts (an attestation refused, a switch malformed) are mailed after its answer, as below.
        if (context && outbox.pending()) context.waitUntil(outbox.flush(systemClock.now()));
        return gate.hsts ? withHsts(answer) : answer;
      }
      // Cloudflare cancels a request's work when its client disconnects, unless it is waited on. A fetch other requests share
      // (a canteen's feed, the central data) would then never settle: the calls sharing it would hang, and the mensa source
      // would count it as running until `MENSA_RUNNING_MS`. Under waitUntil it runs to its end, well inside Cloudflare's 30 s
      // (`MENSA_TIMEOUT_MS`, `outbound.ts`).
      const work = serve(request, env);
      context?.waitUntil(work.catch(() => undefined));
      const answer = await work;
      // The request's alerts are mailed after its answer, which nothing in the mail can change or delay.
      const { outbox } = mailOf(env);
      if (context && outbox.pending()) context.waitUntil(outbox.flush(systemClock.now()));
      return gate.hsts ? withHsts(answer) : answer;
    },
    async scheduled(controller: { cron: string }, env: Env, context: WaitUntil): Promise<void> {
      // The status list's own trigger does that and nothing else: parsing the list needs the invocation's CPU.
      if (controller.cron === STATUS_CRON) {
        const { outbox } = mailOf(env);
        const now = systemClock.now();
        const alert = (finding: Finding) => (log({ alert: finding.name }), note(env, finding));
        context.waitUntil(runStatusCron({ db: env.DB, fetch: (input, init) => fetch(input, init), platform, now, log, alert }).then(() => (outbox.pending() ? outbox.flush(now) : undefined)));
        return;
      }
      const connector = connectorOf(env);
      const daily = controller.cron === DAILY_CRON;
      const swept = connector === null ? Promise.resolve() : (daily ? connector.sweep() : connector.sweepExpired()).then((counts) => log({ janitor: counts }));
      context.waitUntil(swept);
      // The relay's janitor and sweep after the connector's, whether that ran or failed; nothing while its switch is off.
      const after = () => relay.cron(env, daily).catch(() => log({ relay_cron: "failed" }));
      const relayed = swept.then(after, after);
      context.waitUntil(relayed);
      // After the connector's janitor, whether it ran or failed: without a pepper there is no connector, and the check is what says
      // so. The relay's findings (its day, and hourly the account's shared limits) join the connector's in one mail, but the check
      // waits for them at most `RELAY_FINDINGS_MS`: a relay that hangs holds back nothing of the connector's, and says so.
      const relayFound = relayed.then(() => relay.findings(env, daily));
      // Under waitUntil itself, though the check stops waiting: Workers end the invocation once every waitUntil promise has
      // settled and may cancel I/O still pending, such as the brake that hour's analytics raise after the check mailed without them.
      context.waitUntil(relayFound.catch(() => undefined));
      const secrets = [...(pepperOf(env) ? ["PEPPER"] : []), ...(inviteOf(env) ? ["INVITE"] : [])];
      const version = typeof env.CF_VERSION_METADATA?.id === "string" ? env.CF_VERSION_METADATA.id : null;
      const waitMs = options.relayFindingsMs ?? RELAY_FINDINGS_MS;
      const check = async () => {
        const extra = await withTimeout(relayFound, waitMs).catch((): Finding[] => [{ name: "relay_unanswered", seconds: waitMs / 1000 }]);
        const attestStatus = switchesOf(env).on.includes(ANDROID_KEY.kind);
        await runHealthCheck(mailOf(env).deps, { db: env.DB, secrets, version, origin: daily ? "daily" : "hourly", now: systemClock.now(), extra, attestStatus });
      };
      context.waitUntil(swept.then(check, check));
    },
  };
}
