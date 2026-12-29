/**
 * The app's calls to `/v1/*` over an HTTP function the app passes in (expo/fetch on the device, the connector in process in
 * tests). Every result is a union: the answer read, no answer, the link gone (401 or 404: deleted on the server or by its janitor),
 * a rate limit with its wait, or a refusal with the server's error code. The credential is `<link id>.<upload secret>` and goes
 * only into the `Authorization` header; K only into the bodies that need it.
 */
import { base64url } from "../bytes";
import { approvalRequestOf, type ApprovalRequest } from "./approval";
import {
  CARDS_HEADER,
  PAGES_HEADER,
  CARDS_PATH,
  challengeOf,
  contactOf,
  DECK_DELETES_HEADER,
  DECKS_HEADER,
  linkCreatedOf,
  linkStateOf,
  packStoredOf,
  pairingCodeOf,
  PLAN_HEADER,
  planEntryOf,
  sentDeckOf,
  TEXT_PATH,
  type Connection,
  type LinkCreated,
  type LinkState,
  type PairingCode,
  type PlanEntry,
  type PlanEntryBlob,
  type SentDeckBlob,
  type SentDeckEntry,
} from "./contract";

export interface AppHttpRequest {
  method: "GET" | "POST" | "PUT" | "DELETE";
  url: string;
  headers: Readonly<Record<string, string>>;
  body?: string | Uint8Array;
}

/** Null when no answer came (offline, a timeout, TLS failed). */
export type AppHttp = (
  request: AppHttpRequest,
) => Promise<{ status: number; body: string; retryAfter: number | null } | null>;

export type Call<T> =
  | { kind: "ok"; value: T }
  | { kind: "offline" }
  | { kind: "gone" }
  | { kind: "limited"; retryAfter: number }
  | { kind: "refused"; status: number; error: string; retryAfter: number | null };

export interface Credential {
  linkId: string;
  /** U, base64url. */
  secret: string;
}

export interface Attestation {
  challenge: string;
  /** As Apple's framework names the key: standard base64 of its SHA-256. */
  keyId: string;
  /** The attestation object, standard base64. */
  object: string;
}

/**
 * A proof of a kind other than App Attest over a link's challenge (docs/connector.md): the gate's proof as the relay's
 * creation gates give it, `kind` included (`android-key`: `{kind, chain}`; `open`: `{kind, work}`).
 */
export interface KindProof {
  challenge: string;
  proof: Record<string, unknown>;
}

export interface LinkClient {
  /**
   * A challenge for a new link's proof. `kind`: the proof's kind, which the server checks the switch of and whose terms it names
   * (`open`'s work); without it App Attest's, the body `{}` the apps already out send.
   */
  challenge(kind?: string): Promise<Call<{ challenge: string; expiresAt: number; terms: Record<string, unknown> }>>;
  /**
   * A new link with its first code: attested by the device through App Attest (`attestation`, which names no kind, as the apps
   * already out send it) or another kind's proof (`proof`), or with the invite (testers, the e2e).
   */
  link(input: {
    key: Uint8Array;
    secret: string;
    attestation?: Attestation;
    proof?: KindProof;
    invite?: string;
  }): Promise<Call<LinkCreated>>;
  newCode(credential: Credential, key: Uint8Array): Promise<Call<PairingCode>>;
  upload(credential: Credential, sealed: Uint8Array): Promise<Call<Contact>>;
  checked(credential: Credential): Promise<Call<Contact>>;
  state(credential: Credential): Promise<Call<LinkState>>;
  /** Trennen: one connection. */
  endConnection(credential: Credential, id: string): Promise<Call<null>>;
  /** "Ja, das war ich", or an ended one seen. */
  acknowledge(credential: Credential, id: string): Promise<Call<null>>;
  /** Alle trennen und löschen. */
  deleteLink(credential: Credential): Promise<Call<null>>;
  /** A deck the listings named, with its blob; null when it is gone (taken, discarded, run out, its connection ended). */
  deck(credential: Credential, id: string): Promise<Call<SentDeckBlob | null>>;
  /** The student took or discarded it; a deck already gone is what they asked for. */
  deleteDeck(credential: Credential, id: string): Promise<Call<null>>;
  /** A plan change the listings named, with its blob; null when it is gone (applied, run out, its connection ended). */
  planChange(credential: Credential, id: string): Promise<Call<PlanEntryBlob | null>>;
  /** The app applied it (or couldn't open it); a change already gone is done too. */
  deletePlanChange(credential: Credential, id: string): Promise<Call<null>>;
  /** The text pack (docs/connector.md) in place of the one stored; the server's time of it. */
  putText(credential: Credential, pack: Uint8Array): Promise<Call<{ at: number }>>;
  /** The text pack deleted; none stored is done too. */
  deleteText(credential: Credential): Promise<Call<null>>;
  /** The card pack in place of the one stored, and it deleted, as the text pack's. */
  putCards(credential: Credential, pack: Uint8Array): Promise<Call<{ at: number }>>;
  deleteCards(credential: Credential): Promise<Call<null>>;
  /** What the sign-in the app was opened for asks (`approvalTokenOf`), as its consent page names it, and the link's places. */
  approval(credential: Credential, token: string): Promise<Call<ApprovalRequest>>;
  /** Ja to that sign-in, with K as a code request sends it, or Nein (`key` null). Refusals: `ApprovalRefusal`. */
  answerApproval(credential: Credential, token: string, key: Uint8Array | null): Promise<Call<null>>;
}

/** An upload's or heartbeat's answer. */
export interface Contact {
  at: number;
  connections: Connection[];
  /** The link's places for connections. */
  maxConnections: number;
  decks: SentDeckEntry[];
  plan: PlanEntry[];
}

function errorOf(body: string): string {
  try {
    const parsed: unknown = JSON.parse(body);
    const error = typeof parsed === "object" && parsed !== null ? (parsed as { error?: unknown }).error : undefined;
    return typeof error === "string" && /^[a-z_]{1,40}$/.test(error) ? error : "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * How a call reads 401 and 404: a link call as the link gone; a connection, deck or plan call (Trennen, acknowledge, a deck, a plan
 * change) a 404 as the connection, deck or change already gone, which is what the student asked for (the app reads the link's state next, which says if the link
 * is gone too). `cards`: a 404 is refused, since a server from before the card pack (or rolled back to then) knows no such route:
 * read as the link gone, it would cost every student theirs. Whether the link is gone the next contact says.
 */
type Scope = "open" | "link" | "connection" | "cards";

/**
 * `origin`: `https://mcp.studium-autopilot.de`, without a trailing slash. `decks`: every call announces that the app shows decks an
 * assistant sends (`DECKS_HEADER`); `plan`: that it applies Lernplan changes an assistant sends (`PLAN_HEADER`); `deletes`: that
 * those may delete decks too (`DECK_DELETES_HEADER`); `cards`: that it uploads its cards and takes decks and card changes among them
 * (`CARDS_HEADER`); `pages`: that its snapshot carries the student's own pages and it takes changes of them (`PAGES_HEADER`). The app may announce each only once its student saw the consent that says so.
 */
export function createLinkClient(
  origin: string,
  http: AppHttp,
  decks = false,
  plan = false,
  deletes = false,
  cards = false,
  pages = false,
): LinkClient {
  const announce: Record<string, string> = {
    ...(decks ? { [DECKS_HEADER]: "1" } : {}),
    ...(plan ? { [PLAN_HEADER]: "1" } : {}),
    ...(plan && deletes ? { [DECK_DELETES_HEADER]: "1" } : {}),
    ...(plan && deletes && cards ? { [CARDS_HEADER]: "1" } : {}),
    ...(plan && deletes && cards && pages ? { [PAGES_HEADER]: "1" } : {}),
  };
  /** `read` null: the answer is 204 without a body. */
  async function call<T>(
    request: Omit<AppHttpRequest, "url"> & { path: string },
    read: ((body: unknown) => T | null) | null,
    scope: Scope,
  ): Promise<Call<T | null>> {
    const headers = { ...request.headers, ...announce };
    const answer = await http({
      method: request.method,
      url: `${origin}${request.path}`,
      headers,
      ...(request.body !== undefined ? { body: request.body } : {}),
    });
    if (answer === null) return { kind: "offline" };
    if (scope !== "open" && answer.status === 401) return { kind: "gone" };
    if (answer.status === 404 && scope === "link") return { kind: "gone" };
    if (answer.status === 404 && scope === "connection") return { kind: "ok", value: null };
    if (answer.status === 429) return { kind: "limited", retryAfter: answer.retryAfter ?? 60 };
    if (read === null && answer.status === 204) return { kind: "ok", value: null };
    if (read === null || answer.status < 200 || answer.status > 299)
      return { kind: "refused", status: answer.status, error: errorOf(answer.body), retryAfter: answer.retryAfter };
    let parsed: unknown;
    try {
      parsed = JSON.parse(answer.body);
    } catch {
      return { kind: "refused", status: answer.status, error: "unreadable", retryAfter: null };
    }
    const value = read(parsed);
    return value === null
      ? { kind: "refused", status: answer.status, error: "unreadable", retryAfter: null }
      : { kind: "ok", value };
  }
  const json = { "content-type": "application/json" };
  const bearer = (credential: Credential) => ({ authorization: `Bearer ${credential.linkId}.${credential.secret}` });
  // The readers never answer null for a body they accept, so `ok` carries a value wherever `read` isn't null.
  const typed = <T>(made: Promise<Call<T | null>>) => made as Promise<Call<T>>;
  /** What the app sealed, in place of what the server stored of its kind. */
  const putSealed =
    <T>(path: string, read: (value: unknown) => T | null, scope: Scope = "link") =>
    (credential: Credential, body: Uint8Array) =>
      typed(
        call(
          { method: "PUT", path, headers: { "content-type": "application/octet-stream", ...bearer(credential) }, body },
          read,
          scope,
        ),
      );
  const deletePack =
    (path: string, scope: Scope = "link") =>
    (credential: Credential): Promise<Call<null>> =>
      call({ method: "DELETE", path, headers: bearer(credential) }, null, scope);

  return {
    challenge: (kind) =>
      typed(
        call(
          {
            method: "POST",
            path: "/v1/link/challenge",
            headers: json,
            body: kind === undefined ? "{}" : JSON.stringify({ kind }),
          },
          challengeOf,
          "open",
        ),
      ),
    link: ({ key, secret, attestation, proof, invite }) =>
      typed(
        call(
          {
            method: "POST",
            path: "/v1/link",
            headers: json,
            body: JSON.stringify({
              key: base64url(key),
              upload_secret: secret,
              ...(attestation
                ? {
                    attestation: {
                      challenge: attestation.challenge,
                      key_id: attestation.keyId,
                      object: attestation.object,
                    },
                  }
                : {}),
              ...(proof ? { attestation: { ...proof.proof, challenge: proof.challenge } } : {}),
              ...(invite !== undefined ? { invite } : {}),
            }),
          },
          linkCreatedOf,
          "open",
        ),
      ),
    newCode: (credential, key) =>
      typed(
        call(
          {
            method: "POST",
            path: "/v1/link/code",
            headers: { ...json, ...bearer(credential) },
            body: JSON.stringify({ key: base64url(key) }),
          },
          pairingCodeOf,
          "link",
        ),
      ),
    upload: putSealed("/v1/snapshot", contactOf),
    checked: (credential) =>
      typed(call({ method: "POST", path: "/v1/snapshot/checked", headers: bearer(credential) }, contactOf, "link")),
    state: (credential) =>
      typed(call({ method: "GET", path: "/v1/link", headers: bearer(credential) }, linkStateOf, "link")),
    endConnection: (credential, id) =>
      call(
        { method: "DELETE", path: `/v1/link/grant/${encodeURIComponent(id)}`, headers: bearer(credential) },
        null,
        "connection",
      ),
    acknowledge: (credential, id) =>
      call(
        { method: "POST", path: `/v1/link/grant/${encodeURIComponent(id)}/acknowledge`, headers: bearer(credential) },
        null,
        "connection",
      ),
    deleteLink: (credential) => call({ method: "DELETE", path: "/v1/link", headers: bearer(credential) }, null, "link"),
    deck: (credential, id) =>
      call(
        { method: "GET", path: `/v1/deck/${encodeURIComponent(id)}`, headers: bearer(credential) },
        sentDeckOf,
        "connection",
      ),
    deleteDeck: (credential, id) =>
      call(
        { method: "DELETE", path: `/v1/deck/${encodeURIComponent(id)}`, headers: bearer(credential) },
        null,
        "connection",
      ),
    planChange: (credential, id) =>
      call(
        { method: "GET", path: `/v1/plan/${encodeURIComponent(id)}`, headers: bearer(credential) },
        planEntryOf,
        "connection",
      ),
    deletePlanChange: (credential, id) =>
      call(
        { method: "DELETE", path: `/v1/plan/${encodeURIComponent(id)}`, headers: bearer(credential) },
        null,
        "connection",
      ),
    putText: putSealed(TEXT_PATH, packStoredOf),
    deleteText: deletePack(TEXT_PATH),
    putCards: putSealed(CARDS_PATH, packStoredOf, "cards"),
    deleteCards: deletePack(CARDS_PATH, "cards"),
    approval: (credential, token) =>
      typed(
        call(
          {
            method: "POST",
            path: "/v1/link/approval",
            headers: { ...json, ...bearer(credential) },
            body: JSON.stringify({ token }),
          },
          approvalRequestOf,
          "link",
        ),
      ),
    answerApproval: (credential, token, key) =>
      call(
        {
          method: "POST",
          path: "/v1/link/approval/answer",
          headers: { ...json, ...bearer(credential) },
          body: JSON.stringify(key === null ? { token, answer: "no" } : { token, answer: "yes", key: base64url(key) }),
        },
        null,
        "link",
      ),
  };
}
