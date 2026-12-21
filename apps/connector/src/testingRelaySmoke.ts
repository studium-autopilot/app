/**
 * Test support, imported only by the workerd smoke test: two devices through every route of the sync relay over HTTP, as the app
 * will send them, with the largest PUT the relay takes (about 4 MB, streamed through workerd's `FixedLengthStream` into R2) read
 * back byte for byte. Each call is noted as `<METHOD> <route>`; the smoke compares them with the server's route list, so a route
 * added without a call here fails it.
 */
import { LIMITS } from "@studium-autopilot/relay/server";
import { linkClientData, solveWork, type WorkTerms } from "@studium-autopilot/connector/client";
import {
  challengeOf,
  inviteSpace,
  joinSpace,
  listFiles,
  newPathId,
  newToken,
  openSpace,
  putFile,
  sealedBytes,
  type Fetch,
  type Member,
} from "@studium-autopilot/relay/testing";

/** The largest sealed length within the 4 MB a file may have: 29 bytes around 976 blocks of 4 KiB. */
export const LARGEST_FILE_BYTES = 29 + Math.floor((LIMITS.fileBytes - 29) / 4096) * 4096;

export interface RelaySmoke {
  /** `<METHOD> <route>` of each call made. */
  called: string[];
  /** What went wrong, as text: empty when every call answered as it should. */
  problems: string[];
}

export async function smokeRelay(fetch: Fetch, origin: string, invite: string): Promise<RelaySmoke> {
  const called: string[] = [];
  const problems: string[] = [];
  const counting: Fetch = (input, init) => {
    called.push(`${init?.method ?? "GET"} ${new URL(input).pathname.replace(/\/(files|devices)\/[^/]+$/, "/$1/:")}`);
    return fetch(input, init);
  };
  const expectStatus = async (what: string, response: Response, status: number) => {
    if (response.status !== status)
      problems.push(`${what}: HTTP ${response.status} ${(await response.text()).slice(0, 200)}`);
    return response;
  };
  const first = await inviteSpace(counting, origin, invite);
  const second = await joinSpace(counting, origin, first);
  const pathId = newPathId();
  const big = sealedBytes((LARGEST_FILE_BYTES - 29) / 4096);
  const put = await expectStatus("PUT 4 MB", await putFile(counting, origin, first, pathId, big, big.length), 200);
  const { version } = (await put.json()) as { version: number };
  const got = await expectStatus(
    "GET 4 MB",
    await counting(`${origin}/v1/sync/files/${pathId}`, { headers: { authorization: second.authorization } }),
    200,
  );
  const back = new Uint8Array(await got.arrayBuffer());
  if (
    got.headers.get("etag") !== `"${version}"` ||
    back.length !== big.length ||
    !back.every((byte, i) => byte === big[i])
  )
    problems.push("GET 4 MB: not the bytes or version the PUT stored");
  const listed = await expectStatus("list", await listFiles(counting, origin, second), 200);
  await expectStatus("list 304", await listFiles(counting, origin, second, listed.headers.get("etag") ?? ""), 304);
  const third: Member = await joinSpace(counting, origin, first);
  await expectStatus(
    "remove",
    await counting(`${origin}/v1/sync/devices/${third.slot}`, {
      method: "DELETE",
      headers: { authorization: second.authorization },
    }),
    204,
  );
  await expectStatus("removed", await listFiles(counting, origin, third), 401);
  await expectStatus(
    "delete",
    await counting(`${origin}/v1/sync/space`, { method: "DELETE", headers: { authorization: second.authorization } }),
    204,
  );
  await expectStatus("deleted", await listFiles(counting, origin, first), 401);
  // A claim of a join that isn't there: refused before anything is written.
  await expectStatus(
    "no join",
    await counting(`${origin}/v1/sync/join/claim`, {
      method: "POST",
      body: JSON.stringify({ lookup: newToken(), token: newToken() }),
    }),
    404,
  );
  return { called, problems };
}

/**
 * The `open` gate at both sites, as a PC sends it: a space through a proof of work (its pool's count in D1), a device joining it
 * with an attestation that doesn't verify (the join goes in, the space stays `open`) and a PUT under its limits; and a link
 * through `open`, the work over the link's client data, counted against its own cap.
 */
export async function smokeOpen(fetch: Fetch, origin: string): Promise<string[]> {
  const problems: string[] = [];
  const first = await openSpace(fetch, origin);
  const second = await joinSpace(fetch, origin, first, async () => ({
    challenge: (await challengeOf(fetch, origin, "android-key")).challenge,
    proof: { kind: "android-key", chain: ["AAAA"] },
  }));
  const listed = (await (await listFiles(fetch, origin, second)).json()) as { open?: boolean };
  if (listed.open !== true) problems.push("an open space joined without a valid attestation isn't open any more");
  const put = await putFile(fetch, origin, second, newPathId(), sealedBytes(1), 29 + 4096);
  if (put.status !== 200) problems.push(`PUT to an open space: HTTP ${put.status}`);
  const asked = await fetch(`${origin}/v1/link/challenge`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: '{"kind":"open"}',
  });
  const { challenge, work } = (await asked.json()) as { challenge: string; work?: WorkTerms };
  const secret = newToken();
  const nonces = work
    ? await solveWork(webHashing, linkClientData(challenge, secret), work, async () => undefined)
    : null;
  const linked = await fetch(`${origin}/v1/link`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      key: newToken(),
      upload_secret: secret,
      attestation: { kind: "open", challenge, work: nonces },
    }),
  });
  if (linked.status !== 201)
    problems.push(`a link through open: HTTP ${linked.status} ${(await linked.text()).slice(0, 200)}`);
  return problems;
}

const webHashing = {
  crypto: {
    sha256: async (data: Uint8Array) =>
      new Uint8Array(await crypto.subtle.digest("SHA-256", data as Uint8Array<ArrayBuffer>)),
  },
  utf8Encode: (text: string) => new TextEncoder().encode(text),
};
