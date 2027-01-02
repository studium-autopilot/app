import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { IpcMain } from "electron";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
let handlers: Map<string, Handler>;
let databases: Databases;
const opened: string[] = [];
const copied: string[] = [];

const call = (channel: string, ...args: unknown[]) =>
  Promise.resolve().then(() => handlers.get(channel)?.({ senderFrame: { url: "app://studium/" } }, ...args));
const callFrom = (url: string, channel: string, ...args: unknown[]) =>
  Promise.resolve().then(() => handlers.get(channel)?.({ senderFrame: { url } }, ...args));

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "sa-desktop-ipc-"));
  documents = join(base, "Documents", "Studium Autopilot");
  outside = join(base, "outside");
  attachments = join(base, "Temp", "postfach");
  for (const folder of [documents, join(base, "tmp"), attachments, outside]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(outside, "secret.txt"), "nicht für die App");
  handlers = new Map();
  opened.length = 0;
  copied.length = 0;
  databases = createDatabases(join(base, "data"));
  const shell = {
    openPath: async (path: string) => (opened.push(path), ""),
    showItemInFolder: (path: string) => void opened.push(path),
  };
  registerIpc(
    {
      handle: (channel: string, run: Handler) => handlers.set(channel, run),
      on: () => undefined,
    } as unknown as IpcMain,
    {
      info: { documentsFolder: documents, attachmentsFolder: attachments },
      gate: {} as UniGate,
      central: async () => ({ status: 200, bytes: new Uint8Array([123, 125]) }),
      databases,
      secrets: {} as Vault,
      files: createMainFiles({ documents, tmp: join(base, "tmp"), attachments }),
      mail: {
        open: async () => 1,
        write: async () => undefined,
        read: async () => null,
        startTls: async () => undefined,
        close: async () => undefined,
      } as unknown as MailGate,
      openDocument: (uri) => openDocument([documents, attachments], { shell, isFromInternet: async () => true }, uri),
      revealDocuments: async () => 0,
      relay: {} as MainRelay,
      relayFlushed: () => undefined,
      setAppearance: () => undefined,
      copyText: async (text) => void copied.push(text),
      zoom: () => ({ percent: 100, smaller: true, larger: true }),
    },
  );
});

afterEach(() => {
  databases.closeAll();
  rmSync(base, { recursive: true, force: true });
});

describe("IPC path, origin and SQL sandbox", () => {
  it("refuses path escapes, junctions, direct writes to Documents, and calls from non-app origins", async () => {
    for (const path of [
      "Documents/../../outside/secret.txt",
      "Documents/..\\..\\outside\\secret.txt",
      "C:\\Windows\\win.ini",
      "/etc/passwd",
      "Documents/a:stream",
      "Documents/CON",
      "",
    ]) {
      await expect(call(CHANNELS.fileReadBytes, path), path).rejects.toThrow();
      await expect(call(CHANNELS.fileMove, "tmp/a.part", path), path).rejects.toThrow();
    }
    await expect(call(CHANNELS.fileWriteBytes, "Documents/x.pdf", new Uint8Array([1]))).rejects.toThrow();
    await expect(call(CHANNELS.fileWriteBytes, "tmp/../outside/new.txt", new Uint8Array([1]))).rejects.toThrow();

    const link = join(documents, "Abkürzung");
    if (process.platform === "win32") execFileSync("cmd", ["/c", "mklink", "/J", link, outside], { stdio: "ignore" });
    else execFileSync("ln", ["-s", outside, link]);
    await expect(call(CHANNELS.fileReadBytes, "Documents/Abkürzung/secret.txt")).rejects.toThrow();
    await expect(call(CHANNELS.fileMove, "tmp/a.part", "Documents/Abkürzung/neu.txt")).rejects.toThrow();

    writeFileSync(join(documents, "Folien.pdf"), "%PDF");
    expect(await call(CHANNELS.fileOpen, pathToFileURL(join(documents, "Folien.pdf")).href)).toBe("opened");
    await expect(call(CHANNELS.fileOpen, pathToFileURL(join(outside, "secret.txt")).href)).rejects.toThrow();
    await expect(callFrom("https://boese.example.org/", CHANNELS.fileExists, "Documents/Folien.pdf")).rejects.toThrow();
    await expect(callFrom("https://boese.example.org/", CHANNELS.mailOpen, "imap")).rejects.toThrow();
    await expect(call(CHANNELS.mailWrite, 1, "a1 LOGIN x y")).rejects.toThrow(/bad bytes/);
    expect(readFileSync(join(outside, "secret.txt"), "utf8")).toBe("nicht für die App");
  });

  it("copies a text for the app's own page only", async () => {
    await call(CHANNELS.windowCopyText, "Soll\tHaben");
    await expect(callFrom("https://boese.example.org/", CHANNELS.windowCopyText, "x")).rejects.toThrow();
    await expect(call(CHANNELS.windowCopyText, { text: "x" })).rejects.toThrow(/bad text/);
    expect(copied).toEqual(["Soll\tHaben"]);
    // A deck of tens of thousands of cards.
    await call(CHANNELS.windowCopyText, "Soll\tHaben\n".repeat(600_000));
    expect(copied[1]).toHaveLength(6_600_000);
  });

  it("refuses SQL statements that read/write other files or weaken the schema", async () => {
    const h = await call(CHANNELS.dbOpen, "app");
    await call(CHANNELS.dbExec, h, "CREATE TABLE t(x); INSERT INTO t VALUES (1);");
    const other = join(outside, "other.db");
    for (const sql of [
      `ATTACH DATABASE '${join(base, "evil.db")}' AS e`,
      `VACUUM INTO '${join(base, "copy.cmd")}'`,
      "DETACH main",
      `PRAGMA temp_store_directory = '${outside}'`,
      "PRAGMA writable_schema = ON",
      "SELECT load_extension('x')",
    ]) {
      await expect(call(CHANNELS.dbExec, h, sql), sql).rejects.toThrow(/not authorized|authorization denied/);
      await expect(call(CHANNELS.dbAll, h, sql, []), sql).rejects.toThrow(/not authorized|authorization denied/);
    }
    expect([existsSync(join(base, "evil.db")), existsSync(join(base, "copy.cmd")), existsSync(other)]).toEqual([
      false,
      false,
      false,
    ]);
  });
});
