import type { IpcMain } from "electron";
import { describe, expect, it, vi } from "vitest";
import { LABEL_BYTES, MAX_TEXT_BYTES } from "@studium-autopilot/relay";
import { LIMITS } from "@studium-autopilot/uni";
import { MAX_RELAY_REQUEST_MS } from "../../../mobile/src/native/relayHttp";
import { RELAY_CONSENT_VERSION } from "../../../mobile/src/services/relay/keeper";
import { CHANNELS, INVOKE_CHANNELS, type InvokeChannel } from "../channels";
import { registerIpc, type IpcDeps } from "./ipc";
import { IPC_ARG_SCHEMAS, parseIpcArgs } from "./ipcSchemas";
import { MAX_BODY_CHARS, MAX_BYTES, MAX_SQL_CHARS, MAX_URI_CHARS } from "./wire";

type Handler = (event: unknown, ...args: unknown[]) => unknown;

const VALID_REQUEST = {
  url: "https://ovidius.uni-tuebingen.de/ilias.php",
  method: "GET" as const,
  headers: { "x-renderer": "should-be-stripped" },
  body: null,
  redirect: "follow" as const,
  timeoutMs: 10_000,
  maxBytes: 1024,
  allowedHosts: ["ovidius.uni-tuebingen.de"],
  anonymous: false,
};

function setupHarness() {
  const handlers = new Map<string, Handler>();
  const syncHandlers = new Map<string, Handler>();
  const touched = vi.fn();
  const rejectTouch = () => {
    touched();
    throw new Error("handler body should not have run");
  };
  const deps = {
    info: { documentsFolder: "C:\\Docs", attachmentsFolder: "C:\\Temp" },
    gate: { text: rejectTouch, download: rejectTouch, clearCookies: rejectTouch },
    central: rejectTouch,
    databases: { open: rejectTouch, exec: rejectTouch, run: rejectTouch, all: rejectTouch, get: rejectTouch, close: rejectTouch, closeAll: rejectTouch },
    secrets: { get: rejectTouch, set: rejectTouch, delete: rejectTouch },
    files: {
      exists: rejectTouch, list: rejectTouch, mkdir: rejectTouch, move: rejectTouch, adopt: rejectTouch, remove: rejectTouch,
      size: rejectTouch, modifiedAt: rejectTouch, hashFile: rejectTouch, removeEmptyDirectory: rejectTouch, stat: rejectTouch,
      readBytes: rejectTouch, writeBytes: rejectTouch, ensureLocal: rejectTouch, removeTree: rejectTouch,
      openWriter: rejectTouch, writeChunk: rejectTouch, closeWriter: rejectTouch,
    },
    mail: { open: rejectTouch, write: rejectTouch, read: rejectTouch, startTls: rejectTouch, close: rejectTouch, closeAll: rejectTouch },
    openDocument: rejectTouch,
    revealDocuments: rejectTouch,
    relay: {
      availability: rejectTouch, list: rejectTouch, read: rejectTouch, write: rejectTouch, full: rejectTouch, cleanUp: rejectTouch,
      inSpace: rejectTouch, uploadsDone: rejectTouch,
      keeper: { create: rejectTouch, join: rejectTouch, issueCode: rejectTouch, members: rejectTouch, remove: rejectTouch, leave: rejectTouch, deletionsWaiting: rejectTouch, deleteSpace: rejectTouch },
    },
    relayFlushed: rejectTouch,
    setAppearance: rejectTouch,
    zoom: rejectTouch,
  } as unknown as IpcDeps;

  registerIpc(
    {
      handle: (channel: string, run: Handler) => handlers.set(channel, run),
      on: (channel: string, run: Handler) => syncHandlers.set(channel, run),
    } as unknown as IpcMain,
    deps,
  );

  const invoke = (channel: string, ...args: unknown[]) =>
    Promise.resolve(handlers.get(channel)?.({ senderFrame: { url: "app://studium/" }, sender: { isDestroyed: () => true } }, ...args));

  return { handlers, syncHandlers, invoke, touched };
}

describe("IPC Valibot schemas and boundary contract", () => {
  it("covers every invoke channel with a schema and a registered main-process handler", () => {
    const { handlers, syncHandlers } = setupHarness();
    expect(Object.keys(IPC_ARG_SCHEMAS).sort()).toEqual([...INVOKE_CHANNELS].sort());
    expect([...handlers.keys()].sort()).toEqual([...INVOKE_CHANNELS].sort());
    expect(syncHandlers.has(CHANNELS.info)).toBe(true);
  });

  it("normalizes uni requests/downloads, strips renderer headers and allowedHosts, and clamps bounds", () => {
    const [id, req] = parseIpcArgs(CHANNELS.uniText, [
      7,
      { ...VALID_REQUEST, timeoutMs: LIMITS.fileTimeoutMs * 5, answerTimeoutMs: LIMITS.fileTimeoutMs * 3, maxBytes: 1e12, anonymous: true },
    ]);
    expect(id).toBe(7);
    expect(req).toEqual({
      url: VALID_REQUEST.url,
      method: "GET",
      headers: {},
      body: null,
      redirect: "follow",
      timeoutMs: LIMITS.fileTimeoutMs,
      answerTimeoutMs: LIMITS.fileTimeoutMs,
      maxBytes: 2 * 1024 * 1024 * 1024,
      anonymous: true,
    });
    expect("allowedHosts" in req).toBe(false);

    const [, reqFalse] = parseIpcArgs(CHANNELS.uniText, [8, VALID_REQUEST]);
    expect("anonymous" in reqFalse).toBe(false);

    const [, dl] = parseIpcArgs(CHANNELS.uniDownload, [9, { ...VALID_REQUEST, destination: "tmp/sync/file.part" }]);
    expect(dl.destination).toBe("tmp/sync/file.part");
    expect(dl.headers).toEqual({});

    const [file, wait] = parseIpcArgs(CHANNELS.relayRead, [{ device: "d1", name: "a".repeat(128), version: null }, MAX_RELAY_REQUEST_MS * 10]);
    expect(file).toEqual({ device: "d1", name: "a".repeat(128), version: null });
    expect(wait).toBe(MAX_RELAY_REQUEST_MS);
  });

  it("rejects malformed uni, central, db, mail, and window payloads before any handler runs", async () => {
    const { invoke, touched } = setupHarness();
    const cases: [InvokeChannel, unknown[], RegExp][] = [
      // Arity (missing / extra arguments)
      [CHANNELS.relayAvailability, ["extra"], /bad arguments/],
      [CHANNELS.relayFlushed, [1], /bad arguments/],
      [CHANNELS.fileExists, ["Documents/a.pdf", "extra"], /bad arguments/],
      [CHANNELS.dbClose, [], /bad arguments|bad id/],
      // Uni requests & downloads
      [CHANNELS.uniText, [0, VALID_REQUEST], /bad id/],
      [CHANNELS.uniText, [1.5, VALID_REQUEST], /bad id/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, extraField: true }], /bad request/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, method: "DELETE" }], /bad method/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, method: "GET", body: "a=1" }], /bad body/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, method: "POST", body: "x".repeat(MAX_BODY_CHARS + 1) }], /bad body/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, headers: 123 }], /bad headers/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, headers: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`h${i}`, "v"])) }], /bad headers/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, redirect: "error" }], /bad redirect/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, timeoutMs: Number.NaN }], /bad timeout/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, timeoutMs: -1 }], /bad timeout/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, answerTimeoutMs: Number.POSITIVE_INFINITY }], /bad answer timeout/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, maxBytes: 0 }], /bad size limit/],
      [CHANNELS.uniText, [1, { ...VALID_REQUEST, anonymous: "yes" }], /bad anonymous/],
      [CHANNELS.uniDownload, [1, { ...VALID_REQUEST, method: "POST", body: "a=1", destination: "tmp/sync/a.part" }], /bad download/],
      [CHANNELS.uniDownload, [1, { ...VALID_REQUEST, destination: "Documents/evil.pdf" }], /bad destination/],
      [CHANNELS.uniDownload, [1, { ...VALID_REQUEST, destination: "tmp" }], /bad destination/],
      [CHANNELS.uniDownload, [1, { ...VALID_REQUEST, destination: "tmp/postfach/evil.pdf" }], /bad destination/],
      [CHANNELS.uniDownload, [1, { ...VALID_REQUEST, destination: "tmp/POSTFACH/evil.pdf" }], /bad destination/],
      [CHANNELS.uniDownload, [1, { ...VALID_REQUEST, destination: "tmp/../outside/evil.pdf" }], /bad destination/],
      [CHANNELS.uniDownload, [1, { ...VALID_REQUEST, destination: "tmp/CON" }], /bad destination/],
      [CHANNELS.uniClearCookies, [["ok", 42]], /bad hosts/],
      [CHANNELS.uniClearCookies, [["a".repeat(1025)]], /bad hosts/],
      // Central
      [CHANNELS.centralGet, [123], /bad url/],
      [CHANNELS.centralGet, ["https://x/".padEnd(1025, "a")], /bad url/],
      // Database
      [CHANNELS.dbOpen, ["../other.db"], /bad database/],
      [CHANNELS.dbExec, [1, "x".repeat(MAX_SQL_CHARS + 1)], /bad sql/],
      [CHANNELS.dbRun, [1, "SELECT 1", [Number.NaN]], /bad sql params/],
      [CHANNELS.dbAll, [1, "SELECT 1", [Number.POSITIVE_INFINITY]], /bad sql params/],
      [CHANNELS.dbGet, [1, "SELECT 1", [{ nested: true }]], /bad sql params/],
      [CHANNELS.dbRun, [1, "SELECT 1", "not-an-array"], /bad sql params/],
      // File byte caps
      [CHANNELS.fileWriteBytes, ["tmp/a.part", new Uint8Array(MAX_BYTES + 1)], /bad bytes/],
      [CHANNELS.fileWriteChunk, [1, new Uint8Array(MAX_BYTES + 1)], /bad bytes/],
      // Mail
      [CHANNELS.mailOpen, ["mailserv.uni-tuebingen.de"], /bad mail server/],
      [CHANNELS.mailOpen, ["https://imap"], /bad mail server/],
      [CHANNELS.mailWrite, [1, "raw string"], /bad bytes/],
      [CHANNELS.mailWrite, [1, new Uint8Array(MAX_BYTES + 1)], /bad bytes/],
      [CHANNELS.mailRead, [1, 0], /bad timeout/],
      [CHANNELS.mailRead, [1, Number.POSITIVE_INFINITY], /bad timeout/],
      // Window
      [CHANNELS.windowAppearance, ["midnight"], /bad appearance/],
      [CHANNELS.windowZoom, ["200%"], /bad zoom/],
    ];

    for (const [channel, args, pattern] of cases) {
      await expect(invoke(channel, ...args), `${channel}(${JSON.stringify(args.map((a) => (a instanceof Uint8Array ? `<bytes:${a.byteLength}>` : a)))})`).rejects.toThrow(TypeError);
      await expect(invoke(channel, ...args), channel).rejects.toThrow(pattern);
    }
    expect(touched).not.toHaveBeenCalled();
  });

  it("blocks relay.* secret names, unvalidated file paths, non-file URIs, and bad relay payloads at the IPC boundary", async () => {
    const { invoke, touched } = setupHarness();

    for (const key of ["relay.space", "relay.standing", "relay.delete", "RELAY.space", "Relay.X"]) {
      await expect(invoke(CHANNELS.secretGet, key), key).rejects.toThrow(/main process/);
      await expect(invoke(CHANNELS.secretSet, key, "x"), key).rejects.toThrow(/main process/);
      await expect(invoke(CHANNELS.secretDelete, key), key).rejects.toThrow(/main process/);
    }
    for (const badKey of ["", "../etc", "has space", "k".repeat(101), 123, null]) {
      await expect(invoke(CHANNELS.secretGet, badKey), String(badKey)).rejects.toThrow(/bad secret key/);
    }
    await expect(invoke(CHANNELS.secretSet, "uni.username", "x".repeat(64 * 1024 + 1))).rejects.toThrow(/bad secret/);

    for (const badPath of [
      "", "toString", "constructor", "__proto__", "iCloud/a.pdf", "C:\\Windows\\win.ini", "/etc/passwd",
      "Documents/../outside/a.txt", "Documents/a\\b", "Documents/a:stream", "Documents/CON", "Documents/nul.txt",
      "Documents/trailing.", "Documents/trailing ", "Documents/ctrl\u0007.pdf", "Documents/" + "a".repeat(4096),
    ]) {
      await expect(invoke(CHANNELS.fileExists, badPath), badPath).rejects.toThrow(/bad path/);
      await expect(invoke(CHANNELS.fileMove, "tmp/a.part", badPath), badPath).rejects.toThrow(/bad path/);
    }

    for (const badUri of ["https://example.org/a.pdf", "http://127.0.0.1/a", "javascript:alert(1)", "C:\\Docs\\a.pdf", `file:///${"a".repeat(MAX_URI_CHARS)}`]) {
      await expect(invoke(CHANNELS.fileOpen, badUri), badUri).rejects.toThrow(/bad uri/);
      await expect(invoke(CHANNELS.fileReveal, [badUri]), badUri).rejects.toThrow(/bad uris|bad uri/);
    }

    await expect(invoke(CHANNELS.relayJoin, "CODE", "Windows-PC", false, RELAY_CONSENT_VERSION + 1)).rejects.toThrow(/bad consent/);
    await expect(invoke(CHANNELS.relayCreate, "Windows-PC", false, 0)).rejects.toThrow(/bad consent/);
    await expect(invoke(CHANNELS.relayIssueCode, "x".repeat(LABEL_BYTES + 1))).rejects.toThrow(/bad label/);
    await expect(invoke(CHANNELS.relayIssueCode, "ü".repeat(LABEL_BYTES / 2 + 1))).rejects.toThrow(/bad label/);
    await expect(invoke(CHANNELS.relayList, -1)).rejects.toThrow(/bad since/);
    await expect(invoke(CHANNELS.relayMembers, 1.5)).rejects.toThrow(/bad since/);
    await expect(invoke(CHANNELS.relayRead, { device: "d1", name: "state.json", version: null, extra: 1 }, 1000)).rejects.toThrow(/bad file/);
    await expect(invoke(CHANNELS.relayRead, { device: "d1", name: "a".repeat(129), version: null }, 1000)).rejects.toThrow(/bad name/);
    await expect(invoke(CHANNELS.relayWrite, "d1", "state.json", "x".repeat(MAX_TEXT_BYTES + 1))).rejects.toThrow(/bad text/);
    await expect(invoke(CHANNELS.relayFull, "d".repeat(65))).rejects.toThrow(/bad device/);
    await expect(invoke(CHANNELS.relayRemove, "s".repeat(65))).rejects.toThrow(/bad slot/);

    expect(touched).not.toHaveBeenCalled();
  });

  it("never leaks untrusted input values into thrown validation error messages", async () => {
    const { invoke } = setupHarness();
    const sentinels = [
      invoke(CHANNELS.secretGet, "SENTINEL_SECRET_KEY_991!"),
      invoke(CHANNELS.secretSet, "uni.username", "SENTINEL_SECRET_VAL_991".repeat(3000)),
      invoke(CHANNELS.fileReadBytes, "C:\\SENTINEL_PATH_991\\secret.txt"),
      invoke(CHANNELS.fileOpen, "https://SENTINEL_URL_991.example.org/x"),
      invoke(CHANNELS.mailOpen, "SENTINEL_MAIL_HOST_991"),
      invoke(CHANNELS.dbOpen, "SENTINEL_DB_991"),
    ];
    for (const pending of sentinels) {
      const error = await pending.then(() => null, (caught: unknown) => caught);
      expect(error).toBeInstanceOf(TypeError);
      expect((error as Error).message).not.toMatch(/SENTINEL_/);
    }
  });
});
