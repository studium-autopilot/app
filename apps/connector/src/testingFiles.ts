/**
 * Test support for the files an assistant asks for (`get_document`, docs/connector.md › Files), imported only by tests: a server
 * whose waits move the test's clock and let the device act, a pusher that records what it was asked to send, a student whose link
 * has a text pack and a registered device, and the device's side: list the requests, open each under K, seal the file and upload
 * it, or say why not.
 */
import { randomBytes } from "node:crypto";
import type { Alert, FilePusher, FileWake, HttpResponse, PushResult, PushTarget } from "@studium-autopilot/connector";
import {
  FILES_HEADER,
  fileRequestsOf,
  openFileRequest,
  sealFile,
  sealPushTarget,
  type FileAbout,
} from "@studium-autopilot/connector/client";
import { MAX_WAITING } from "../../../packages/connector/src/file/fileRules";
import { MAX_SEALED_PUSH_BYTES } from "../../../packages/connector/src/file/pushTarget";
import { MAX_SEALED_REQUEST_BYTES } from "../../../packages/connector/src/file/requestBlob";
import { testFile } from "../../../packages/connector/src/file/testing";
import { packBytes, TEXT_SOURCES } from "../../../packages/connector/src/text/testing";
import { d1Store, type D1Database } from "./d1Store";
import type { R2BucketLike } from "./r2Packs";
import {
  appCall,
  base64url,
  CLAUDE,
  connectedStudent,
  json,
  platform,
  testDatabase,
  testServer,
  tokenCall,
  toolCall,
  type TestLink,
  type TestServer,
  type TestStudent,
} from "./testing";

export const APNS: PushTarget = { kind: "apns", token: "ab".repeat(32), sandbox: false };
export const FCM: PushTarget = { kind: "fcm", token: `fcm-token-${"x".repeat(40)}` };

export interface FileServer {
  server: TestServer;
  /** What the pusher was asked to send: where, and the wake-up as it was handed over. */
  pushes: ({ target: PushTarget } & FileWake)[];
  /** What the pusher answers. */
  push: { answer: PushResult };
  /** Each pause of a tool call's wait; `during` runs after each, as the device acting meanwhile. */
  sleeps: number[];
  during: { act: () => Promise<void> };
  /** The alert lines the connector logged. */
  alerts: Alert[];
}

/** The connector on `db` with the files' copies in `bucket`; `pusher: null` sends nothing (no credentials set). */
export function fileServer(
  db: D1Database,
  bucket: R2BucketLike,
  options: { pusher?: FilePusher | null; start?: number; store?: D1Database } = {},
): FileServer {
  const pushes: FileServer["pushes"] = [];
  const push = { answer: "sent" as PushResult };
  const sleeps: number[] = [];
  const during = { act: async () => undefined };
  const alerts: Alert[] = [];
  const recorder: FilePusher = { push: async (target, wake) => (pushes.push({ target, ...wake }), push.answer) };
  const pusher = options.pusher === null ? {} : { pusher: options.pusher ?? recorder };
  const server: TestServer = testServer(db, options.start, {
    store: d1Store(options.store ?? db, bucket),
    alert: (line) => void alerts.push(line),
    files: {
      sleep: async (ms) => {
        sleeps.push(ms);
        server.advance(ms);
        await during.act();
      },
      ...pusher,
    },
  });
  return { server, pushes, push, sleeps, during, alerts };
}

/** Registers how `link`'s app is woken: `PUT /v1/files/device`, with the announcement. */
export async function registerDevice(
  server: TestServer,
  link: TestLink,
  target: PushTarget | "desktop" | "none" = APNS,
): Promise<HttpResponse> {
  link.app = { ...link.app, [FILES_HEADER]: "1" };
  const kind = target === "desktop" ? "desktop" : target === "none" ? "apns" : target.kind;
  const push =
    typeof target === "object" ? { push: base64url(await sealPushTarget(platform, link.key, link.id, target)) } : {};
  return appCall(server, link, "PUT", "/v1/files/device", { body: JSON.stringify({ kind, ...push }) });
}

/** A connected student (acknowledged unless `fresh`) whose link stored a text pack and registered `target`. */
export async function fileStudent(
  server: TestServer,
  target: PushTarget | "desktop" | "none" = APNS,
  fresh = false,
): Promise<TestStudent> {
  const student = await connectedStudent(server, fresh);
  const text = await appCall(server, student.link, "PUT", "/v1/text", {
    passed: await packBytes(TEXT_SOURCES, student.link.id, student.link.key),
  });
  if (text.status !== 200) throw new Error(`text: ${text.status}`);
  const registered = await registerDevice(server, student.link, target);
  if (registered.status !== 204) throw new Error(`register: ${registered.status} ${registered.body}`);
  return student;
}

/** `student` with a fresh access token, as its client gets one when the last ran out (after an hour). */
export async function refreshed(server: TestServer, student: TestStudent): Promise<TestStudent> {
  const response = await tokenCall(server, {
    grant_type: "refresh_token",
    refresh_token: student.refresh,
    client_id: CLAUDE,
  });
  if (response.status !== 200) throw new Error(`refresh: ${response.status}`);
  const tokens = json(response) as { access_token: string; refresh_token: string };
  return { ...student, access: tokens.access_token, refresh: tokens.refresh_token };
}

/** The waiting requests as the device lists them, opened under its K. */
export async function listed(server: TestServer, link: TestLink) {
  const requests = fileRequestsOf(json(await appCall(server, link, "GET", "/v1/files"))) ?? [];
  return Promise.all(
    requests.map(async (entry) => ({
      ...entry,
      opened: await openFileRequest(platform, link.key, link.id, entry.id, entry.sealed),
    })),
  );
}

/** The file the device sends for a request: `testFile` of `length` bytes. */
export const deviceFile = (length = 40_000): { about: FileAbout; file: Uint8Array } => testFile(length);

/** The device uploads `file` for request `id`, sealed for it. */
export async function uploadFile(
  server: TestServer,
  link: TestLink,
  id: string,
  file = deviceFile(),
): Promise<HttpResponse> {
  const sealed = await sealFile(platform, link.key, link.id, id, file.about, file.file);
  return appCall(server, link, "PUT", `/v1/files/${id}`, { passed: sealed });
}

/** The device answers every waiting request with `file`, or says `reason`. */
export async function deviceAnswers(
  server: TestServer,
  link: TestLink,
  answer: { file?: ReturnType<typeof deviceFile>; reason?: string } = {},
): Promise<HttpResponse[]> {
  const answers: HttpResponse[] = [];
  for (const entry of await listed(server, link)) {
    if (answer.reason)
      answers.push(
        await appCall(server, link, "POST", `/v1/files/${entry.id}/unavailable`, {
          body: JSON.stringify({ reason: answer.reason }),
        }),
      );
    else answers.push(await uploadFile(server, link, entry.id, answer.file));
  }
  return answers;
}

/** `get_document` as `student`: the parsed result, and the answer as the client got it. */
export async function getDocument(
  server: TestServer,
  student: TestStudent,
  args: Record<string, unknown> = { document: TEXT_SOURCES[0]?.id },
) {
  const response = await toolCall(server, student.access, "get_document", args);
  const result = (
    json(response) as {
      result: { content: Record<string, unknown>[]; structuredContent?: Record<string, unknown>; isError?: boolean };
    }
  ).result;
  const error = result.isError
    ? (JSON.parse(result.content[0]?.text as string) as { error: Record<string, unknown> }).error
    : null;
  return { response, result, error };
}

const sizeOf = async (db: D1Database) =>
  ((await db.prepare("SELECT 1").all()) as { meta?: { size_after?: number } }).meta?.size_after ?? 0;

/** A link's registration for file requests at its largest (`registrationStorage.test.ts`): an address sealed at the cap, the day's count at it. */
export async function widestRegistration(db: D1Database, linkId: string, now: number): Promise<void> {
  await db
    .prepare(
      "UPDATE links SET file_kind = 'fcm', file_push = ?, file_at = ?, file_day = '2026-11-16', files_today = 20 WHERE id = ?",
    )
    .bind(randomBytes(MAX_SEALED_PUSH_BYTES).toString("base64"), now, linkId)
    .run();
}

/**
 * What the file requests take in D1 at their cap (`MAX_WAITING` at once, whoever's): each at the largest the tool writes, its
 * sealed request at the cap and a copy's length counted, measured over 200 rows in a database of their own.
 */
export async function fileRequestsAtCap(now: number): Promise<{ bytes: number; text: string }> {
  const own = await testDatabase();
  try {
    const id = () => randomBytes(16).toString("base64url");
    const before = await sizeOf(own.db);
    for (let i = 0; i < 200; i++) {
      await own.db
        .prepare(
          "INSERT INTO file_requests (id, link_id, expires_at, pushed_at, request, state, reason, bytes, answered_at, mark) VALUES (?, ?, ?, ?, ?, 'stored', NULL, ?, ?, ?)",
        )
        .bind(
          id(),
          id(),
          now + 3_600_000,
          now,
          randomBytes(MAX_SEALED_REQUEST_BYTES).toString("base64"),
          5_000_000,
          now,
          id(),
        )
        .run();
    }
    const each = Math.ceil(((await sizeOf(own.db)) - before) / 200);
    return {
      bytes: MAX_WAITING * each,
      text: `(${MAX_WAITING} of ${each} bytes) ${((MAX_WAITING * each) / 1_000_000).toFixed(2)} MB`,
    };
  } finally {
    await own.dispose();
  }
}

/** The keys of request `id`'s copies in `bucket`, one per claim that stored or left one (`r2Files.ts`). */
export const copiesOf = async (bucket: R2BucketLike, id: string): Promise<string[]> =>
  (await bucket.list({ prefix: `file/${id}/`, limit: 1_000 })).objects.map((object) => object.key);

/** `bucket` with each put and delete passed through `hooks` first: a hook may fail it, or act meanwhile. */
export function hookedBucket(
  bucket: R2BucketLike,
  hooks: { put?: (key: string) => Promise<void>; delete?: (keys: string | string[]) => Promise<void> },
): R2BucketLike {
  return {
    put: async (key, value) => (await hooks.put?.(key), bucket.put(key, value)),
    get: (key, options) => bucket.get(key, options),
    delete: async (keys) => (await hooks.delete?.(keys), bucket.delete(keys)),
    list: (options) => bucket.list(options),
  };
}

/** The file a result carries, decoded from its embedded resource. */
export const fileOf = (result: { content: Record<string, unknown>[] }): Uint8Array | null => {
  const resource = result.content.find((part) => part.type === "resource")?.resource as { blob?: string } | undefined;
  return resource?.blob === undefined ? null : new Uint8Array(Buffer.from(resource.blob, "base64"));
};
