/**
 * Test support, imported only by the workerd smoke test: two devices through every route of the sync relay over HTTP, as the app
 * will send them, with the largest PUT the relay takes (about 4 MB, streamed through workerd's `FixedLengthStream` into R2) read
 * back byte for byte. Each call is noted as `<METHOD> <route>`; the smoke compares them with the server's route list, so a route
 * added without a call here fails it.
 */
import { liveMessageOf } from "@studium-autopilot/relay";
import { LIMITS, LIVE_REMOVED, LIVE_REPLACED } from "@studium-autopilot/relay/server";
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
  problems.push(...(await smokeLive(counting, origin, first, second)));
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

/** What of a WebSocket in workerd's hands the smoke uses. */
interface LiveEnd {
  accept(): void;
  send(text: string): void;
  close(): void;
  addEventListener(type: "message" | "close", listener: (event: { data?: unknown; code?: number }) => void): void;
}

/** Two devices on the live channel, in a real Durable Object: one's upload reaches the other, and a sign of life is answered. */
async function smokeLive(fetch: Fetch, origin: string, first: Member, second: Member): Promise<string[]> {
  const problems: string[] = [];
  const listen = async (member: Member) => {
    const response = await fetch(`${origin}/v1/sync/live`, {
      headers: { authorization: member.authorization, upgrade: "websocket", origin },
    });
    const socket = (response as unknown as { webSocket: LiveEnd | null }).webSocket;
    if (response.status !== 101 || !socket) problems.push(`live: HTTP ${response.status}`);
    const heard: string[] = [];
    socket?.addEventListener("message", (event) => void heard.push(String(event.data)));
    socket?.accept();
    return { socket, heard };
  };
  const hears = async (what: string, heard: readonly string[], text: string) => {
    for (const end = Date.now() + 5_000; Date.now() < end; await new Promise((resume) => setTimeout(resume, 20)))
      if (heard.some((one) => one.includes(text))) return;
    problems.push(`live: ${what} never came, only ${JSON.stringify(heard)}`);
  };
  const [phone, pc] = [await listen(first), await listen(second)];
  await hears("the other device", phone.heard, '"others":1');
  const put = await putFile(fetch, origin, first, newPathId(), sealedBytes(1), 29 + 4096);
  const { list_seq } = (await put.json()) as { list_seq: number };
  await hears("the upload", pc.heard, `"seq":${list_seq}`);
  if (phone.heard.some((one) => one.includes(`"seq":${list_seq}`)))
    problems.push("live: a device heard its own upload");
  pc.socket?.send("ping");
  await hears("the answer to a sign of life", pc.heard, "pong");
  // Only what comes from here on: the phone's first message said nobody else is open, too.
  phone.heard.length = 0;
  pc.socket?.close();
  await hears("the other device's leaving", phone.heard, '"others":0}');
  phone.socket?.close();
  return problems;
}

/** Node's own WebSocket, as the Windows app opens the line with. */
type LineSocket = new (url: string, options: { headers: Record<string, string> }) => WebSocket;

/**
 * How the server ends a line, over a connection of its own to `address`: a device that opens a second one loses the first, and one
 * taken out of the space loses its line, each told why.
 */
export async function smokeLineEnds(fetch: Fetch, origin: string, invite: string, address: URL): Promise<string[]> {
  const first = await inviteSpace(fetch, origin, invite);
  const second = await joinSpace(fetch, origin, first);
  const problems: string[] = [];
  /** An open line, and the code it ends with (0: not within 5 s). */
  const open = async () => {
    const socket = new (WebSocket as unknown as LineSocket)(`ws://${address.host}/v1/sync/live`, {
      headers: { authorization: second.authorization },
    });
    let end: (code: number) => void = () => undefined;
    const ended = new Promise<number>((resolve) => (end = resolve));
    socket.addEventListener("close", (event) => end(event.code));
    const spoke = new Promise<null>((resolve) =>
      socket.addEventListener("message", (event) => {
        const word = liveMessageOf(String(event.data));
        const code = word.kind === "message" ? word.message.end : undefined;
        if (code !== undefined) end(code);
        else resolve(null);
      }),
    );
    if ((await Promise.race([ended, spoke])) !== null) problems.push("line ends: a line never opened");
    return async () => {
      const code = await Promise.race([ended, new Promise<number>((resolve) => setTimeout(() => resolve(0), 5_000))]);
      // The word alone isn't the end: the server closes the socket too. Node says so in its state; its `close` event waits for the
      // connection under it, which workerd here leaves open.
      for (let i = 0; i < 100 && socket.readyState === WebSocket.OPEN; i++)
        await new Promise((resolve) => setTimeout(resolve, 50));
      if (socket.readyState === WebSocket.OPEN) problems.push(`line ends: told ${code}, but the socket stays open`);
      return code;
    };
  };
  const before = await open();
  const now = await open();
  const replaced = await before();
  if (replaced !== LIVE_REPLACED) problems.push(`line ends: replaced by the same device with ${replaced}`);
  await fetch(`${origin}/v1/sync/devices/${second.slot}`, {
    method: "DELETE",
    headers: { authorization: first.authorization },
  });
  const removed = await now();
  if (removed !== LIVE_REMOVED) problems.push(`line ends: removed with ${removed}`);
  return problems;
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
