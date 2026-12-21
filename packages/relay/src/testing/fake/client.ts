/**
 * Test support: a device's side of the relay's HTTP, in a few calls, over any `fetch` (the fake's, the Worker's in Miniflare or
 * in workerd). Bodies and names are random bytes of the lengths sealing makes: the server never opens them, and a test that
 * needs real sealing seals with the package's own functions.
 */
import { base64url, solveWork, type WorkTerms } from "@studium-autopilot/connector/client";
import { joinClientData, spaceClientData } from "../../creation";
import { NAME_HEADER } from "../../protocol";
import { fakeAttest } from "./attest";

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface Member {
  space: string;
  slot: string;
  token: string;
  /** `Bearer <space>.<slot>.<T>`. */
  authorization: string;
}

/**
 * Random bytes, drawn 64 KiB at a time (`getRandomValues` takes no more), on an `ArrayBuffer` of their own: a request body under
 * every lib the repo compiles with (the app's DOM types take no `SharedArrayBuffer` view).
 */
function random(length: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(length);
  for (let at = 0; at < length; at += 65_536)
    globalThis.crypto.getRandomValues(out.subarray(at, Math.min(length, at + 65_536)));
  return out;
}
export const newToken = (): string => base64url(random(32));
export const newPathId = (): string => base64url(random(16));
/** A sealed name's length: the box's 29 bytes around 193 (`names.ts`). */
export const newSealedName = (): string => base64url(random(222));
/** A sealed label's length: the box's 29 bytes around 32 (`labels.ts`). */
export const newSealedLabel = (): string => base64url(random(61));
/** Bytes of a length sealing makes: 29 around `blocks` 4 KiB blocks. */
export const sealedBytes = (blocks: number): Uint8Array<ArrayBuffer> => random(29 + blocks * 4096);

const memberOf = (space: string, slot: string, token: string): Member => ({
  space,
  slot,
  token,
  authorization: `Bearer ${space}.${slot}.${token}`,
});

const post = (fetch: Fetch, origin: string, path: string, body: unknown, authorization?: string) =>
  fetch(`${origin}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(authorization ? { authorization } : {}) },
    body: JSON.stringify(body),
  });

async function expectStatus(response: Response, status: number, what: string): Promise<unknown> {
  const text = await response.text();
  if (response.status !== status) throw new Error(`${what}: HTTP ${response.status} ${text.slice(0, 200)}`);
  return text === "" ? null : JSON.parse(text);
}

/** A new space made through the invite gate, and its first device. */
export async function inviteSpace(fetch: Fetch, origin: string, invite: string): Promise<Member> {
  const { challenge } = (await expectStatus(
    await post(fetch, origin, "/v1/sync/challenge", { kind: "invite" }),
    200,
    "challenge",
  )) as { challenge: string };
  const token = newToken();
  const made = (await expectStatus(
    await post(fetch, origin, "/v1/sync/space", { challenge, token, proof: { kind: "invite", invite } }),
    201,
    "space",
  )) as { space: string; slot: string };
  return memberOf(made.space, made.slot, token);
}

/** SHA-256 and UTF-8 as a device's platform gives them, for the work and the client data. */
const hashing = {
  crypto: {
    sha256: async (data: Uint8Array) =>
      new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", data as Uint8Array<ArrayBuffer>)),
  },
  utf8Encode: (text: string) => new TextEncoder().encode(text),
};

/** A challenge of `kind` and what its answer says besides it (an `open` challenge's `work`). */
export async function challengeOf(
  fetch: Fetch,
  origin: string,
  kind: string,
): Promise<{ challenge: string; work?: WorkTerms }> {
  return (await expectStatus(await post(fetch, origin, "/v1/sync/challenge", { kind }), 200, "challenge")) as {
    challenge: string;
    work?: WorkTerms;
  };
}

/** The nonces of an `open` proof over the space's client data for `challenge` and `token`, under the challenge's terms. */
export async function openWork(
  challenge: string,
  token: string,
  terms: WorkTerms,
  clientData = spaceClientData,
): Promise<number[]> {
  const nonces = await solveWork(hashing, await clientData(hashing, challenge, token), terms, async () => undefined);
  if (nonces === null) throw new Error("no nonce solves the work");
  return nonces;
}

/**
 * Nonces that fall one bit short on every part: each part's hash has `bits - 1` leading zero bits but not `bits`, so only a server
 * that counts every bit refuses them. The work's format written out again from docs/relay.md, not taken from the solver.
 */
export async function shortWork(challenge: string, token: string, terms: WorkTerms): Promise<number[]> {
  const seed = await hashing.crypto.sha256(
    hashing.utf8Encode(`studium-autopilot open work v1\n${await spaceClientData(hashing, challenge, token)}`),
  );
  const zeros = (hash: Uint8Array) => {
    let bits = 0;
    while (bits < 32 && ((hash[bits >> 3] ?? 0) & (0x80 >> (bits & 7))) === 0) bits++;
    return bits;
  };
  const nonces: number[] = [];
  for (let part = 0; part < terms.parts; part++) {
    for (let nonce = 0; ; nonce++) {
      const message = new Uint8Array(37);
      message.set(seed);
      message[32] = part;
      new DataView(message.buffer).setUint32(33, nonce);
      if (zeros(await hashing.crypto.sha256(message)) === terms.bits - 1) {
        nonces.push(nonce);
        break;
      }
    }
  }
  return nonces;
}

/** A new space made through the `open` gate (a proof of work over its challenge), and its first device. */
export async function openSpace(fetch: Fetch, origin: string): Promise<Member> {
  const { challenge, work } = await challengeOf(fetch, origin, "open");
  if (!work) throw new Error("an open challenge without its work");
  const token = newToken();
  const proof = { kind: "open", work: await openWork(challenge, token, work) };
  const made = (await expectStatus(
    await post(fetch, origin, "/v1/sync/space", { challenge, token, proof }),
    201,
    "space",
  )) as { space: string; slot: string };
  return memberOf(made.space, made.slot, token);
}

/**
 * What a joining device sends to attest itself (`join/claim`'s `attestation`): the fake's App Attest stand-in over
 * `joinClientData` of an `app-attest` challenge and its token, or over `clientData`, or a challenge of `challengeKind`, where a
 * test passes another.
 */
export async function joinAttestation(
  fetch: Fetch,
  origin: string,
  token: string,
  clientData = joinClientData,
  challengeKind = "app-attest",
): Promise<Record<string, unknown>> {
  const { challenge } = await challengeOf(fetch, origin, challengeKind);
  const attested = await fakeAttest(
    await hashing.crypto.sha256(hashing.utf8Encode(await clientData(hashing, challenge, token))),
  );
  if (attested.kind !== "ok") throw new Error("the stand-in didn't attest");
  return { challenge, proof: { kind: "app-attest", key_id: attested.keyId, object: attested.object } };
}

/**
 * `member` opens a join and a new device takes it: the new member, with its label sent. `attest`: the new device attests itself
 * with the claim (`joinAttestation`, or what the test passes for its token).
 */
export async function joinSpace(
  fetch: Fetch,
  origin: string,
  member: Member,
  attest?: true | ((token: string) => Promise<unknown>),
): Promise<Member> {
  const lookup = newToken();
  await expectStatus(
    await post(fetch, origin, "/v1/sync/join", { lookup, blob: base64url(random(200)) }, member.authorization),
    201,
    "join",
  );
  const token = newToken();
  const attestation =
    attest === undefined
      ? undefined
      : attest === true
        ? await joinAttestation(fetch, origin, token)
        : await attest(token);
  const claim = { lookup, token, ...(attestation === undefined ? {} : { attestation }) };
  const claimed = (await expectStatus(await post(fetch, origin, "/v1/sync/join/claim", claim), 201, "claim")) as {
    space: string;
    slot: string;
  };
  const joined = memberOf(claimed.space, claimed.slot, token);
  const labelled = await fetch(`${origin}/v1/sync/label`, {
    method: "PUT",
    headers: { authorization: joined.authorization, "content-type": "application/json" },
    body: JSON.stringify({ label: newSealedLabel() }),
  });
  await expectStatus(labelled, 204, "label");
  return joined;
}

export const putFile = (
  fetch: Fetch,
  origin: string,
  member: Member,
  pathId: string,
  body: Uint8Array | ReadableStream<Uint8Array>,
  length: number,
  name = newSealedName(),
) =>
  fetch(`${origin}/v1/sync/files/${pathId}`, {
    method: "PUT",
    headers: {
      authorization: member.authorization,
      "content-length": String(length),
      "content-type": "application/octet-stream",
      [NAME_HEADER]: name,
    },
    body: body as RequestInit["body"],
    ...(body instanceof Uint8Array ? {} : { duplex: "half" }),
  } as RequestInit);

export const listFiles = (fetch: Fetch, origin: string, member: Member, etag?: string) =>
  fetch(`${origin}/v1/sync/files`, {
    headers: { authorization: member.authorization, ...(etag ? { "if-none-match": etag } : {}) },
  });

export interface Listing {
  list_seq: number;
  files: { id: string; name: string; version: number; size: number }[];
  devices: { slot: string; label: string | null; seen: string }[];
}

export async function listing(fetch: Fetch, origin: string, member: Member): Promise<{ etag: string; body: Listing }> {
  const response = await listFiles(fetch, origin, member);
  const body = (await expectStatus(response, 200, "list")) as Listing;
  return { etag: response.headers.get("etag") ?? "", body };
}

/**
 * A body that sends `head`, then waits for `release()` before the rest: an upload held open mid-way. `taken` resolves once the
 * server has read the head and asks for more: the stream queues the head unasked, and the relay reads a body only after its claim.
 * That holds only where the stream is handed to the relay in-process (the fake, `production.fetch` in Node); over a socket the
 * HTTP client pulls it, and `taken` would resolve before the claim.
 */
export function heldBody(
  bytes: Uint8Array,
  head: number,
): { stream: ReadableStream<Uint8Array>; taken: Promise<void>; release(): void; fail(): void } {
  let go: (value: "go" | "fail") => void = () => undefined;
  const gate = new Promise<"go" | "fail">((resolve) => (go = resolve));
  let took: () => void = () => undefined;
  const taken = new Promise<void>((resolve) => (took = resolve));
  let sent = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!sent) {
        sent = true;
        controller.enqueue(bytes.slice(0, head));
        return;
      }
      took();
      if ((await gate) === "fail") return controller.error(new Error("the client went away"));
      controller.enqueue(bytes.slice(head));
      controller.close();
    },
  });
  return { stream, taken, release: () => go("go"), fail: () => go("fail") };
}
