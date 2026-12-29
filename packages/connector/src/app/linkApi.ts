/**
 * The app's API (`/v1/*`): a challenge for an attestation, link the device (attested, or with the invite: `linkGate.ts`), get a
 * pairing code, upload the sealed snapshot, say "nothing changed", list and end connections, delete everything. The app
 * authenticates with `Authorization: Bearer <link id>.<upload secret>`; the store keeps the credential's SHA-256. K comes with each code request and is kept only wrapped under that code. The server never sees the
 * snapshot in plaintext here: it stores the blob as the device sealed it. Answers carry the connections, and each new one says
 * `new` until the app acknowledges it (`POST /v1/link/grant/<id>/acknowledge`) after asking "Neue Verbindung: chatgpt.com –
 * warst du das?": an answer the app never showed (a background upload, a lost response) spends nothing. One that ended before
 * that also says `ended`: its tombstone stays until the app acknowledges it. They also name the deck an AI client sent, once the
 * student acknowledged that client (`deckApi.ts`), when the link's app announced it shows decks (`DECKS_HEADER`; 1.0.0 never
 * does, and its answers stay as they were, without `decks`), and likewise the Lernplan changes waiting (`planApi.ts`, `plan`) when it
 * announced it applies them (`PLAN_HEADER`). The text and card packs have routes of their own (`packApi.ts`), so have the files an assistant
 * asks for (`fileApi.ts`), and so has a sign-in the app approves instead of a code (`approvalApi.ts`). Times are ms; the app
 * writes the sentences.
 */
import { berlinToday } from "@studium-autopilot/core";
import { CHALLENGE_MS, issueChallenge } from "../attest/challenge";
import { OPEN_KIND } from "../attest/work";
import { readKey } from "../bytes";
import {
  CARDS_HEADER,
  DECK_DELETES_HEADER,
  DECKS_HEADER,
  MAX_SNAPSHOT_BYTES,
  PAGES_HEADER,
  PLAN_HEADER,
} from "../client/contract";
import type { ServerDeps } from "../deps";
import {
  emptyResponse,
  failResponse as fail,
  jsonResponse,
  readJsonBody as readJson,
  retryResponse,
  type HttpRequest,
  type HttpResponse,
} from "../http";
import { hashSecret, isId, KEY_BYTES, randomId, tokenOwner, wrapKey } from "../keys";
import { LIFETIMES } from "../oauth/grantTokens";
import { serverOf } from "../oauth/params";
import { MAX_GRANTS } from "../oauth/token";
import { formatPairingCode, newPairingCode, pairingLookup, pairingSecret } from "../pairingCode";
import type { LinkRecord } from "../store";
import { approvalRoute } from "./approvalApi";
import { LINKS_PER_DAY, MAX_LINKS, roomLeft } from "./capacity";
import { deckRoute, decksOf } from "./deckApi";
import { fileRoute, followFiles, isFileRoute, removeFilesOf } from "./fileApi";
import { attesterFor, linkGate } from "./linkGate";
import { UNSEEN_DAYS } from "./janitor";
import { planEntriesFor, planRoute } from "./planApi";
import { isPackRoute, packRoute, removePacksOf } from "./packApi";

const MIN_SNAPSHOT_BYTES = 1 + 12 + 1 + 16;
const SNAPSHOT_VERSIONS: readonly number[] = [1];
const UPLOAD_EVERY_MS = 60_000;
const UPLOADS_PER_DAY = 50;
/**
 * Pairing codes per link: one every 30 s, 20 a Berlin day. A student needs one per AI client and a few more for typos; anyone may
 * get a credential, and each code writes 5 rows (docs/connector.md › Limits).
 */
const CODE_EVERY_MS = 30_000;
const CODES_PER_DAY = 20;
const DAY_MS = 86_400_000;

const rateLimited = (seconds: number) => retryResponse(429, "rate_limited", seconds);

/** The link whose credential the request carries: 401 for a wrong secret, 404 for a link that is gone (deleted or expired). */
async function linkOf(
  deps: ServerDeps,
  request: HttpRequest,
): Promise<{ ok: true; link: LinkRecord } | { ok: false; response: HttpResponse }> {
  const match = /^Bearer\s+(\S+)\s*$/i.exec(request.header("authorization") ?? "");
  const credential = match?.[1] ?? "";
  const id = tokenOwner(credential);
  if (id === null) return { ok: false, response: fail(401, "unauthorized") };
  const link = await deps.store.link(id);
  if (link === null) return { ok: false, response: fail(404, "not_found") };
  if ((await hashSecret(deps.platform, credential)) !== link.credentialHash)
    return { ok: false, response: fail(401, "unauthorized") };
  return { ok: true, link };
}

/** The link's connections, the new ones marked until the app acknowledges them, and those that ended unseen as such. */
async function connections(deps: ServerDeps, linkId: string) {
  const grants = await deps.store.grantsOf(linkId);
  return grants.map((grant) => ({
    id: grant.id,
    client: grant.client.host,
    kind: grant.client.kind,
    since: grant.createdAt,
    refreshed: grant.refreshedAt,
    ...(grant.acknowledgedAt === null ? { new: true } : {}),
    ...(grant.endedAt !== null ? { ended: grant.endedAt } : {}),
  }));
}

/** The link's places for connections: `MAX_GRANTS`, or the link's own cap (docs/connector.md). */
const placesOf = (link: LinkRecord) => link.maxGrants ?? MAX_GRANTS;

/**
 * What every answer of the link's lists: its connections and their places and, for a link whose app shows decks, the deck
 * waiting; for one whose app applies Lernplan changes, those waiting.
 */
async function listing(deps: ServerDeps, link: LinkRecord) {
  return {
    connections: await connections(deps, link.id),
    max_connections: placesOf(link),
    ...(link.decks ? { decks: await decksOf(deps, link.id) } : {}),
    ...(link.plan ? { plan: await planEntriesFor(deps, link) } : {}),
  };
}

const announcesDecks = (request: HttpRequest) => request.header(DECKS_HEADER) === "1";
/**
 * Only a store that keeps the plan inbox takes the announcement, and only for a link whose app shows decks (the plan tier lists
 * `send_flashcards` too, `tools/registry.ts`): elsewhere the link stays as it was.
 */
const announcesPlan = (deps: ServerDeps, request: HttpRequest, decks: boolean) =>
  decks && deps.store.plans !== undefined && request.header(PLAN_HEADER) === "1";
/** Beside the plan, the app announced that it also deletes the decks a change names (`delete_flashcards`). */
const announcesDeletes = (plan: boolean, request: HttpRequest) => plan && request.header(DECK_DELETES_HEADER) === "1";

/** Beside both, the app announced that it uploads its cards and takes card changes; only a store that keeps the packs hears it. */
const announcesCards = (deps: ServerDeps, deletes: boolean, request: HttpRequest) =>
  deletes && deps.store.cards !== undefined && request.header(CARDS_HEADER) === "1";

/** What of the plan inbox the app announced, all of it from one request. */
function announcement(deps: ServerDeps, request: HttpRequest) {
  const decks = announcesDecks(request);
  const plan = announcesPlan(deps, request, decks);
  const deletes = announcesDeletes(plan, request);
  const cards = announcesCards(deps, deletes, request);
  return { decks, plan, deletes, cards, pages: cards && request.header(PAGES_HEADER) === "1" };
}

/** A 429 while the link may not have another code yet, else null. */
function codeLimit(link: LinkRecord, now: number, day: string): HttpResponse | null {
  if (link.codeDay !== null && now - link.pairedAt < CODE_EVERY_MS)
    return rateLimited(Math.ceil((link.pairedAt + CODE_EVERY_MS - now) / 1000));
  return link.codeDay === day && link.codesToday >= CODES_PER_DAY ? rateLimited(3600) : null;
}

/** A 429 while the link may not upload yet, else null. */
function uploadLimit(link: LinkRecord, now: number, day: string): HttpResponse | null {
  if (link.lastUploadAt !== null && now - link.lastUploadAt < UPLOAD_EVERY_MS)
    return rateLimited(Math.ceil((link.lastUploadAt + UPLOAD_EVERY_MS - now) / 1000));
  return link.uploadDay === day && link.uploadsToday >= UPLOADS_PER_DAY ? rateLimited(3600) : null;
}

/**
 * A fresh pairing code for the link, K waiting under it; it replaces any open one. Null when the link was deleted meanwhile, or
 * when the code limits refuse it (the store checks them as it writes).
 */
async function issueCode(deps: ServerDeps, linkId: string, key: Uint8Array) {
  const now = deps.clock.now();
  const code = newPairingCode(deps.platform);
  const wrapped = await wrapKey(deps.platform, pairingSecret(deps.platform, deps.pepper, code), "pairing", linkId, key);
  const expiresAt = now + LIFETIMES.pairing;
  const limits = { day: berlinToday(deps.clock), every: CODE_EVERY_MS, perDay: CODES_PER_DAY };
  if (
    !(await deps.store.putPairing(
      await pairingLookup(deps.platform, deps.pepper, code),
      { linkId, key: wrapped, expiresAt },
      now,
      limits,
    ))
  )
    return null;
  return { code: formatPairingCode(code), code_expires_at: expiresAt };
}

/**
 * A challenge for the attestation of a new link, for any kind whose attester is on: the body's `kind`, absent (the apps already
 * out send `{}`) App Attest. Nothing is read or written (`attest/challenge.ts`).
 */
async function challenge(deps: ServerDeps, request: HttpRequest): Promise<HttpResponse> {
  const found = attesterFor(deps, readJson(request)?.kind);
  if (!found.ok) return fail(found.status, found.error);
  const issued = await issueChallenge(deps);
  return jsonResponse(
    200,
    { challenge: issued.challenge, expires_at: issued.expiresAt, ...found.attester.terms },
    { "cache-control": "no-store" },
  );
}

async function createLink(deps: ServerDeps, request: HttpRequest): Promise<HttpResponse> {
  const body = readJson(request);
  const gate = await linkGate(deps, body);
  if (!gate.ok) return gate.response;
  const key = readKey(body?.key, KEY_BYTES);
  const secret = readKey(body?.upload_secret, 32);
  if (key === null || secret === null || typeof body?.upload_secret !== "string") return fail(400, "invalid_request");
  // An attestation sent again meets the link it made, or its challenge's mark once that link was deleted: one attestation, one
  // link. The mark lasts as long as the challenge can, 5 minutes from now at most.
  if (gate.id !== null && (await deps.store.link(gate.id)) !== null) return fail(409, "challenge_used");
  const full = () => fail(503, "connector_full", { retry_after: 86_400 }, { "retry-after": "86400" });
  const usage = await roomLeft(deps);
  if (usage === null) return full();
  const id = gate.id ?? randomId(deps.platform);
  const credentialHash = await hashSecret(deps.platform, `${id}.${body.upload_secret}`);
  const now = deps.clock.now();
  // A link without an attestation counts against its own day's cap too, in the same statement as the link (A039).
  const open = gate.kind === OPEN_KIND && deps.openLink ? { openPerDay: deps.openLink.perDay } : {};
  const caps = { max: MAX_LINKS, day: Math.floor(now / DAY_MS), perDay: LINKS_PER_DAY, ...open };
  const challengeUntil = gate.id === null ? {} : { challengeUntil: now + CHALLENGE_MS };
  const link = { id, credentialHash, now, ...announcement(deps, request), ...challengeUntil };
  const created = await deps.store.createLink(link, caps);
  if (created === "used") return fail(409, "challenge_used");
  if (created === "full") {
    deps.alert?.({ alert: "connector_full", links: usage.links, bytes: usage.bytes });
    return full();
  }
  if (created === "today" || created === "open_today") {
    const error = created === "today" ? "links_today" : "open_links_today";
    deps.alert?.({ alert: error, links: created === "today" ? LINKS_PER_DAY : (deps.openLink?.perDay ?? 0) });
    const retry = Math.ceil((DAY_MS - (now % DAY_MS)) / 1000);
    return fail(503, error, { retry_after: retry }, { "retry-after": `${retry}` });
  }
  const issued = await issueCode(deps, id, key);
  if (issued === null) return fail(404, "not_found");
  return jsonResponse(201, {
    link_id: id,
    ...issued,
    connector_url: serverOf(request).resource,
    max_connections: MAX_GRANTS,
  });
}

async function newCode(deps: ServerDeps, request: HttpRequest, link: LinkRecord): Promise<HttpResponse> {
  const key = readKey(readJson(request)?.key, KEY_BYTES);
  if (key === null) return fail(400, "invalid_request");
  const now = deps.clock.now();
  const day = berlinToday(deps.clock);
  const limited = codeLimit(link, now, day);
  if (limited !== null) return limited;
  const issued = await issueCode(deps, link.id, key);
  if (issued !== null) return jsonResponse(200, issued);
  // Refused as it was written: the link is gone, or another request got the code a moment before.
  const current = await deps.store.link(link.id);
  return current === null
    ? fail(404, "not_found")
    : (codeLimit(current, now, day) ?? rateLimited(CODE_EVERY_MS / 1000));
}

async function upload(deps: ServerDeps, request: HttpRequest, link: LinkRecord): Promise<HttpResponse> {
  const blob = request.bytes;
  if (blob === undefined || blob.length > MAX_SNAPSHOT_BYTES)
    return fail(blob === undefined ? 400 : 413, blob === undefined ? "invalid_request" : "too_large");
  if (blob.length < MIN_SNAPSHOT_BYTES || !SNAPSHOT_VERSIONS.includes(blob[0] as number))
    return fail(400, "invalid_request");
  const now = deps.clock.now();
  const day = berlinToday(deps.clock);
  const limited = uploadLimit(link, now, day);
  if (limited !== null) return limited;
  if (!(await deps.store.saveSnapshot(link.id, blob, now, { day, every: UPLOAD_EVERY_MS, perDay: UPLOADS_PER_DAY }))) {
    // Refused as it was written: the link is gone, or another upload went in a moment before.
    const current = await deps.store.link(link.id);
    return current === null
      ? fail(404, "not_found")
      : (uploadLimit(current, now, day) ?? rateLimited(UPLOAD_EVERY_MS / 1000));
  }
  return jsonResponse(200, { uploaded: now, ...(await listing(deps, link)) });
}

async function checked(deps: ServerDeps, link: LinkRecord): Promise<HttpResponse> {
  const now = deps.clock.now();
  // A heartbeat within a minute of the last says nothing new; the store doesn't write it, so a looping app costs no writes.
  if (link.checkedAt === null || now - link.checkedAt >= UPLOAD_EVERY_MS)
    await deps.store.checked(link.id, now, UPLOAD_EVERY_MS);
  return jsonResponse(200, { checked: now, ...(await listing(deps, link)) });
}

async function describe(deps: ServerDeps, link: LinkRecord): Promise<HttpResponse> {
  return jsonResponse(200, {
    link_id: link.id,
    created: link.createdAt,
    uploaded: link.uploadedAt,
    checked: link.checkedAt,
    deleted_after: link.seenAt + UNSEEN_DAYS * DAY_MS,
    ...(await listing(deps, link)),
  });
}

/** `/v1/...` by method and path; null for a path that isn't the app's. */
export async function linkApi(deps: ServerDeps, request: HttpRequest, path: string): Promise<HttpResponse | null> {
  if (!path.startsWith("/v1/")) return null;
  if (request.header("origin") !== null) return fail(403, "forbidden");
  const route = `${request.method} ${path}`;
  if (route === "POST /v1/link/challenge") return challenge(deps, request);
  if (route === "POST /v1/link") return createLink(deps, request);
  const grantPath = /^\/v1\/link\/grant\/([^/]+)(\/acknowledge)?$/.exec(path);
  const grantRoute = grantPath && (grantPath[2] ? request.method === "POST" : request.method === "DELETE");
  const deckPath = /^\/v1\/deck\/([^/]+)$/.exec(path);
  const deckMethod = deckPath !== null && (request.method === "GET" || request.method === "DELETE");
  const planPath = /^\/v1\/plan\/([^/]+)$/.exec(path);
  const planMethod = planPath !== null && (request.method === "GET" || request.method === "DELETE");
  const known = [
    "POST /v1/link/code",
    "POST /v1/link/approval",
    "POST /v1/link/approval/answer",
    "PUT /v1/snapshot",
    "POST /v1/snapshot/checked",
    "GET /v1/link",
    "DELETE /v1/link",
  ];
  const packMethod = isPackRoute(request.method, path);
  const fileMethod = isFileRoute(request.method, path);
  if (!known.includes(route) && !grantRoute && !deckMethod && !planMethod && !fileMethod && !packMethod)
    return fail(404, "not_found");
  const found = await linkOf(deps, request);
  if (!found.ok) return found.response;
  let { link } = found;
  // The link follows what the app installed now says, so an assistant sends only what that app shows; the link is written only
  // when that changes (an update, the consent's notice OK'd, or a build without decks installed over one with them). A deck or a
  // change waiting meanwhile stays, unlisted, until an app that shows it calls again or it runs out.
  if (route !== "DELETE /v1/link") {
    const said = announcement(deps, request);
    const { decks, plan, deletes, cards, pages } = said;
    if (link.decks !== decks) await deps.store.announceDecks(link.id, decks);
    const differs =
      (link.plan ?? false) !== plan ||
      (link.deletes ?? false) !== deletes ||
      (link.cards ?? false) !== cards ||
      (link.pages ?? false) !== pages;
    if (deps.store.announcePlan && differs) await deps.store.announcePlan(link.id, plan, deletes, cards, pages);
    link = await followFiles(deps, request, { ...link, ...said });
  }
  if (deckPath) return deckRoute(deps, request.method, deckPath[1] ?? "", link.id);
  if (planPath) return planRoute(deps, request.method, planPath[1] ?? "", link);
  if (fileMethod) return fileRoute(deps, request, path, link);
  if (packMethod) return packRoute(deps, request, path, link);
  if (grantPath) {
    const id = grantPath[1] ?? "";
    const done =
      isId(id) &&
      (grantPath[2]
        ? await deps.store.acknowledge(id, link.id, deps.clock.now())
        : await deps.store.deleteGrant(id, link.id));
    return done ? emptyResponse(204) : fail(404, "not_found");
  }
  switch (route) {
    case "POST /v1/link/code":
      return newCode(deps, request, link);
    case "POST /v1/link/approval":
    case "POST /v1/link/approval/answer":
      return approvalRoute(deps, request, link, route.endsWith("/answer"), CODES_PER_DAY);
    case "PUT /v1/snapshot":
      return upload(deps, request, link);
    case "POST /v1/snapshot/checked":
      return checked(deps, link);
    case "GET /v1/link":
      return describe(deps, link);
    default:
      // The files' copies and the packs first: an object that couldn't be deleted keeps its link, and the app asks again.
      if (!(await removeFilesOf(deps, link.id)) || !(await removePacksOf(deps.store, [link.id])))
        return fail(503, "temporarily_unavailable", { retry_after: 60 }, { "retry-after": "60" });
      await deps.store.deleteLink(link.id);
      // Again: a pack whose upload ended between the two found its link still there. One that ends after now finds it gone
      // (`packApi.ts`). What R2 doesn't delete here, the nightly sweep does.
      await removePacksOf(deps.store, [link.id]);
      return emptyResponse(204);
  }
}
