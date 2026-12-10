import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { IpcMain } from "electron";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { UniError } from "@studium-autopilot/uni";
import { CHANNELS } from "../channels";
import { createMainFiles } from "./files/documents";
import { openDocument } from "./files/shellOpen";
import { registerIpc } from "./ipc";
import type { MailGate } from "./mail/gate";
import type { MainRelay } from "./relay/mainRelay";
import { createDatabases, type Databases } from "./store/database";
import type { Vault } from "./store/secrets";
import type { UniGate } from "./uni/gate";

type Handler = (event: unknown, ...args: unknown[]) => unknown;

let base: string;
let documents: string;
let outside: string;
let attachments: string;
const mailCalls: unknown[][] = [];
const centralCalls: string[] = [];
let handlers: Map<string, Handler>;
let databases: Databases;
const opened: string[] = [];
const appearances: string[] = [];
const zooms: (string | null)[] = [];

/** The renderer's calls as the preload makes them: through the channel, from the app's page or another. */
const call = (channel: string, ...args: unknown[]) => Promise.resolve().then(() => handlers.get(channel)?.({ senderFrame: { url: "app://studium/" } }, ...args));
const callFrom = (url: string, channel: string, ...args: unknown[]) => Promise.resolve().then(() => handlers.get(channel)?.({ senderFrame: { url } }, ...args));

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "sa-desktop-ipc-"));
  documents = join(base, "Documents", "Studium Autopilot");
  outside = join(base, "outside");
  attachments = join(base, "Temp", "postfach");
  for (const folder of [documents, join(base, "tmp"), attachments, outside]) mkdirSync(folder, { recursive: true });
  mailCalls.length = 0;
  centralCalls.length = 0;
  const recordMail = (name: string) => async (...args: unknown[]) => void mailCalls.push([name, ...args]);
  writeFileSync(join(outside, "secret.txt"), "nicht für die App");
  handlers = new Map();
  opened.length = 0;
  appearances.length = 0;
  zooms.length = 0;
  databases = createDatabases(join(base, "data"));
  const shell = { openPath: async (path: string) => {
      opened.push(path);
      return "";
    }, showItemInFolder: (path: string) => void opened.push(path) };
  registerIpc({ handle: (channel: string, run: Handler) => handlers.set(channel, run), on: () => undefined } as unknown as IpcMain, {
    info: { documentsFolder: documents, attachmentsFolder: attachments },
    gate: {} as UniGate,
    central: async (url) => {
      centralCalls.push(url);
      if (!url.endsWith("?t=1")) throw new UniError("blocked-host", { host: new URL(url).host });
      return { status: 200, bytes: new Uint8Array([123, 125]) };
    },
    databases,
    secrets: {} as Vault,
    files: createMainFiles({ documents, tmp: join(base, "tmp"), attachments }),
    mail: { open: recordMail("open"), write: recordMail("write"), read: recordMail("read"), startTls: recordMail("startTls"), close: recordMail("close") } as unknown as MailGate,
    openDocument: (uri) => openDocument([documents, attachments], { shell, isFromInternet: async () => true }, uri),
    revealDocuments: async () => 0,
    relay: {} as MainRelay,
    relayFlushed: () => undefined,
    setAppearance: (appearance) => void appearances.push(appearance),
    zoom: (change) => (zooms.push(change), { percent: 110, smaller: true, larger: true }),
  });
});

describe("Darstellung", () => {
  it("sets the window's appearance to Hell, Dunkel or Windows' own, and nothing else", async () => {
    for (const appearance of ["dark", "light", "system"]) await call(CHANNELS.windowAppearance, appearance);
    for (const bad of ["Dark", "", null, { toString: () => "dark" }, ["dark"]]) await expect(call(CHANNELS.windowAppearance, bad)).rejects.toThrow("bad appearance");
    await expect(callFrom("https://evil.example/", CHANNELS.windowAppearance, "dark")).rejects.toThrow("not the app's page");
    expect(appearances).toEqual(["dark", "light", "system"]);
  });

  it("steps the window's size (Größe) or reads it, and takes nothing else", async () => {
    for (const change of ["in", "out", "reset", "get"]) expect(await call(CHANNELS.windowZoom, change)).toEqual({ percent: 110, smaller: true, larger: true });
    for (const bad of ["In", "", null, 1.5, ["in"]]) await expect(call(CHANNELS.windowZoom, bad)).rejects.toThrow("bad zoom");
    await expect(callFrom("https://evil.example/", CHANNELS.windowZoom, "in")).rejects.toThrow("not the app's page");
    expect(zooms).toEqual(["in", "out", "reset", null]);
  });
});
afterEach(() => {
  databases.closeAll();
  rmSync(base, { recursive: true, force: true });
});

const ESCAPES = [
  "Documents/../../outside/secret.txt",
  "Documents/..\\..\\outside\\secret.txt",
  "..\\..\\outside\\secret.txt",
  "../outside/secret.txt",
  "Documents/S100/../../../outside/secret.txt",
  "C:\\Windows\\win.ini",
  "C:/Windows/win.ini",
  "/etc/passwd",
  "\\\\server\\share\\x",
  "iCloud/x.pdf",
  "Documents/a:stream",
  "Documents/CON",
  "Documents/S100/",
  "",
];

describe("the student's folder through the bridge", () => {
  it("refuses every path that leaves it, for reading and for writing", async () => {
    for (const path of ESCAPES) {
      await expect(call(CHANNELS.fileReadBytes, path), path).rejects.toThrow();
      await expect(call(CHANNELS.fileExists, path), path).rejects.toThrow();
      await expect(call(CHANNELS.fileList, path), path).rejects.toThrow();
      await expect(call(CHANNELS.fileMove, "tmp/a.part", path), path).rejects.toThrow();
      await expect(call(CHANNELS.fileAdopt, path), path).rejects.toThrow();
      await expect(call(CHANNELS.fileRemove, path), path).rejects.toThrow();
      await expect(call(CHANNELS.fileOpenWriter, path), path).rejects.toThrow();
    }
    await expect(call(CHANNELS.fileWriteBytes, "tmp/../outside/new.txt", new Uint8Array([1]))).rejects.toThrow();
    expect(readFileSync(join(outside, "secret.txt"), "utf8")).toBe("nicht für die App");
    expect(existsSync(join(outside, "new.txt"))).toBe(false);
  });

  it("writes only downloads in flight directly; documents get into the folder by a move, as the sync does", async () => {
    await expect(call(CHANNELS.fileWriteBytes, "Documents/x.pdf", new Uint8Array([1]))).rejects.toThrow();
    await call(CHANNELS.fileWriteBytes, "tmp/document-sync/a.part", new Uint8Array([37, 80, 68, 70]));
    await call(CHANNELS.fileMove, "tmp/document-sync/a.part", "Documents/S100 Mathe/S100 Folien.pdf");
    expect(readFileSync(join(documents, "S100 Mathe", "S100 Folien.pdf"), "latin1")).toBe("%PDF");
    expect(await call(CHANNELS.fileList, "Documents")).toEqual([{ name: "S100 Mathe", directory: true }]);
    expect(await call(CHANNELS.fileStat, "Documents/S100 Mathe/S100 Folien.pdf")).toMatchObject({ size: 4 });
  });

  it("doesn't follow a junction in the folder to elsewhere on the disk", async () => {
    const link = join(documents, "Abkürzung");
    if (process.platform === "win32") execFileSync("cmd", ["/c", "mklink", "/J", link, outside], { stdio: "ignore" });
    else execFileSync("ln", ["-s", outside, link]);
    await expect(call(CHANNELS.fileReadBytes, "Documents/Abkürzung/secret.txt")).rejects.toThrow();
    await expect(call(CHANNELS.fileMove, "tmp/a.part", "Documents/Abkürzung/neu.txt")).rejects.toThrow();
    await expect(call(CHANNELS.fileAdopt, "Documents/Abkürzung/secret.txt")).rejects.toThrow();
  });

  it("opens only files inside it, and answers nobody but the app's page", async () => {
    writeFileSync(join(documents, "Folien.pdf"), "%PDF");
    expect(await call(CHANNELS.fileOpen, pathToFileURL(join(documents, "Folien.pdf")).href)).toBe("opened");
    await expect(call(CHANNELS.fileOpen, pathToFileURL(join(outside, "secret.txt")).href)).rejects.toThrow();
    await expect(call(CHANNELS.fileOpen, "https://boese.example.org/x.pdf")).rejects.toThrow();
    expect(opened).toEqual([join(documents, "Folien.pdf")]);
    await expect(callFrom("https://boese.example.org/", CHANNELS.fileExists, "Documents/Folien.pdf")).rejects.toThrow();
    await expect(callFrom("file:///C:/x.html", CHANNELS.fileReadBytes, "Documents/Folien.pdf")).rejects.toThrow();
  });
});

describe("mail attachments through the bridge", () => {
  it("open from the attachment folder only, not from the rest of the app's temporary folder", async () => {
    await call(CHANNELS.fileWriteBytes, "tmp/postfach/r1/Merkblatt.pdf", new Uint8Array([37, 80, 68, 70]));
    await call(CHANNELS.fileWriteBytes, "tmp/document-sync/a.pdf", new Uint8Array([37, 80, 68, 70]));
    expect(await call(CHANNELS.fileOpen, pathToFileURL(join(attachments, "r1", "Merkblatt.pdf")).href)).toBe("opened");
    await expect(call(CHANNELS.fileOpen, pathToFileURL(join(base, "tmp", "document-sync", "a.pdf")).href)).rejects.toThrow();
    await expect(call(CHANNELS.fileOpen, pathToFileURL(join(attachments, "..", "..", "outside", "secret.txt")).href)).rejects.toThrow();
    expect(opened).toEqual([join(attachments, "r1", "Merkblatt.pdf")]);
  });
});

describe("the mail channels", () => {
  it("check their arguments before the gate sees them, and answer nobody but the app's page", async () => {
    await expect(call(CHANNELS.mailWrite, 0, new Uint8Array([1]))).rejects.toThrow(/bad id/);
    await expect(call(CHANNELS.mailWrite, 1, "a1 LOGIN x y")).rejects.toThrow(/bad bytes/);
    await expect(call(CHANNELS.mailRead, 1, Number.NaN)).rejects.toThrow(/bad timeout/);
    await expect(call(CHANNELS.mailStartTls, "1")).rejects.toThrow(/bad id/);
    await expect(callFrom("https://boese.example.org/", CHANNELS.mailOpen, "imap")).rejects.toThrow();
    expect(mailCalls).toEqual([]);
    expect(await call(CHANNELS.mailWrite, 1, new Uint8Array([1]))).toEqual({ ok: true, value: null });
    expect(mailCalls).toEqual([["write", 1, new Uint8Array([1])]]);
  });
});

describe("the central data's channel", () => {
  it("takes one string, answers only the app's page, and hands a refusal back as data", async () => {
    const manifest = "https://studium-autopilot.github.io/ecoba-daten/v1/manifest.json?t=1";
    await expect(call(CHANNELS.centralGet, { url: manifest })).rejects.toThrow(/bad url/);
    await expect(call(CHANNELS.centralGet, `${manifest}${"x".repeat(1024)}`)).rejects.toThrow(/bad url/);
    await expect(callFrom("https://boese.example.org/", CHANNELS.centralGet, manifest)).rejects.toThrow();
    expect(centralCalls).toEqual([]);
    expect(await call(CHANNELS.centralGet, manifest)).toEqual({ ok: true, value: { status: 200, bytes: new Uint8Array([123, 125]) } });
    expect(await call(CHANNELS.centralGet, "https://boese.example.org/x")).toEqual({
      ok: false, error: { kind: "blocked-host", host: "boese.example.org", status: null },
    });
  });
});

describe("the databases through the bridge", () => {
  it("run the app's statements, and refuse every way SQL has to read or write another file", async () => {
    const h = await call(CHANNELS.dbOpen, "app");
    await call(CHANNELS.dbExec, h, "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
    await call(CHANNELS.dbExec, h, "CREATE TABLE t(x); PRAGMA user_version = 3");
    expect(await call(CHANNELS.dbRun, h, "INSERT INTO t VALUES (?)", [1])).toBe(1);
    expect(await call(CHANNELS.dbGet, h, "PRAGMA user_version", [])).toEqual({ user_version: 3 });
    const s = await call(CHANNELS.dbOpen, "search");
    await call(CHANNELS.dbExec, s, "CREATE VIRTUAL TABLE f USING fts5(x)");
    await call(CHANNELS.dbRun, s, "INSERT INTO f (x) VALUES (?)", ["Optimierung univariater Funktionen"]);
    expect(await call(CHANNELS.dbAll, s, "SELECT snippet(f, 0, '[', ']', '…', 8) AS s FROM f WHERE f MATCH ?", ["univariater"])).toEqual([
      { s: "Optimierung [univariater] Funktionen" },
    ]);

    const other = join(outside, "other.db");
    const refused = [
      `ATTACH DATABASE '${join(base, "evil.db")}' AS e; CREATE TABLE e.t(x)`,
      `ATTACH '${other}' AS o`,
      `VACUUM INTO '${join(base, "copy.cmd")}'`,
      "VACUUM",
      "DETACH main",
      `PRAGMA temp_store_directory = '${outside}'`,
      `PRAGMA data_store_directory = '${outside}'`,
      "PRAGMA writable_schema = ON",
      "SELECT load_extension('x')",
    ];
    for (const sql of refused) {
      await expect(call(CHANNELS.dbExec, h, sql), sql).rejects.toThrow(/not authorized|authorization denied/);
      await expect(call(CHANNELS.dbAll, h, sql, []), sql).rejects.toThrow(/not authorized|authorization denied/);
      await expect(call(CHANNELS.dbRun, s, sql, []), sql).rejects.toThrow(/not authorized|authorization denied/);
      await expect(call(CHANNELS.dbGet, s, sql, []), sql).rejects.toThrow(/not authorized|authorization denied/);
    }
    expect([existsSync(join(base, "evil.db")), existsSync(join(base, "copy.cmd")), existsSync(other)]).toEqual([false, false, false]);
    expect(await call(CHANNELS.dbAll, h, "SELECT x FROM t", [])).toEqual([{ x: 1 }]);
  });
});

describe("a uni request's answer arriving (F4)", () => {
  it("is told to the page that asked by the request's id alone, before the request is through", async () => {
    const told: unknown[][] = [];
    let finish: () => void = () => undefined;
    const gate = {
      text: async (_request: unknown, _signal: unknown, onAnswer?: () => void) => {
        onAnswer?.();
        await new Promise<void>((resolve) => (finish = resolve));
        return { status: 200, url: "https://ovidius.uni-tuebingen.de/ilias.php", headers: {}, body: "" };
      },
    } as unknown as UniGate;
    const own = new Map<string, Handler>();
    registerIpc({ handle: (channel: string, run: Handler) => own.set(channel, run), on: () => undefined } as unknown as IpcMain, {
      info: { documentsFolder: documents, attachmentsFolder: attachments },
      gate,
      central: async () => ({ status: 200, bytes: new Uint8Array() }),
      databases,
      secrets: {} as Vault,
      files: createMainFiles({ documents, tmp: join(base, "tmp"), attachments }),
      mail: {} as MailGate,
      openDocument: async () => "missing",
      revealDocuments: async () => 0,
      relay: {} as MainRelay,
      relayFlushed: () => undefined,
      setAppearance: () => undefined,
      zoom: () => ({ percent: 100, smaller: true, larger: true }),
    });
    const sender = { isDestroyed: () => false, send: (...args: unknown[]) => void told.push(args) };
    const request = { url: "https://ovidius.uni-tuebingen.de/ilias.php", method: "GET", headers: {}, body: null, redirect: "follow", timeoutMs: 1000, maxBytes: 1000 };
    const pending = Promise.resolve(own.get(CHANNELS.uniText)?.({ senderFrame: { url: "app://studium/" }, sender }, 7, request));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(told).toEqual([[CHANNELS.uniAnswered, 7]]);
    finish();
    expect(await pending).toMatchObject({ ok: true });
    await expect(Promise.resolve().then(() => own.get(CHANNELS.uniText)?.({ senderFrame: { url: "https://evil.example/" }, sender }, 8, request))).rejects.toThrow("not the app's page");
  });
});
