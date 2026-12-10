import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { appDatabaseState, createDatabases, isNewAppDatabase } from "./database";
import { PASSWORD_KEY, createVault, rendererSecrets, type Cipher } from "./secrets";

const folders: string[] = [];
const folder = () => {
  const made = mkdtempSync(join(tmpdir(), "sa-desktop-store-"));
  folders.push(made);
  return made;
};
afterEach(() => folders.splice(0).forEach((made) => rmSync(made, { recursive: true, force: true })));

/** A stand-in for DPAPI in Node: AES-GCM under a key of the test, so the file holds ciphertext as it does with safeStorage. */
function testCipher(): Cipher {
  const key = randomBytes(32);
  return {
    encrypt: async (plain) => {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
      return new Uint8Array(Buffer.concat([iv, cipher.getAuthTag(), body]));
    },
    decrypt: async (sealed) => {
      const bytes = Buffer.from(sealed);
      const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
      decipher.setAuthTag(bytes.subarray(12, 28));
      return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
    },
  };
}

describe("the database files", () => {
  it("survive a restart: written, closed, reopened by a new process's databases, read back", () => {
    const data = folder();
    const first = createDatabases(data);
    const handle = first.open("app");
    first.exec(handle, "CREATE TABLE note (id TEXT PRIMARY KEY, text TEXT, bytes BLOB)");
    first.exec(handle, "BEGIN IMMEDIATE");
    expect(first.run(handle, "INSERT INTO note VALUES (?, ?, ?)", ["a", "Klausur am Montag", new Uint8Array([1, 2, 3])])).toBe(1);
    first.exec(handle, "COMMIT");
    first.closeAll();

    const second = createDatabases(data);
    const again = second.open("app");
    expect(second.get(again, "SELECT id, text, bytes FROM note WHERE id = ?", ["a"])).toEqual({ id: "a", text: "Klausur am Montag", bytes: new Uint8Array([1, 2, 3]) });
    expect(second.all(again, "SELECT id FROM note", [])).toEqual([{ id: "a" }]);
    second.closeAll();
  });

  it("keeps the search index in a file of its own, with FTS5", () => {
    const databases = createDatabases(folder());
    const search = databases.open("search");
    expect(search).not.toBe(databases.open("app"));
    databases.exec(search, "CREATE VIRTUAL TABLE page USING fts5(text)");
    databases.run(search, "INSERT INTO page (text) VALUES (?)", ["Optimierung univariater Funktionen"]);
    expect(databases.all(search, "SELECT text FROM page WHERE page MATCH ?", ["univariater"])).toHaveLength(1);
    databases.closeAll();
  });

  it("count as a new install where the page does: no file, or one without a device id, so the vault's relay space is cleared", () => {
    const data = folder();
    expect(isNewAppDatabase(data)).toBe(true);
    const databases = createDatabases(data);
    const app = databases.open("app");
    // A file the first start opened but left before its migrations or its device id (the page then draws a new id).
    expect(isNewAppDatabase(data)).toBe(true);
    databases.exec(app, "CREATE TABLE device_value (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    expect(isNewAppDatabase(data)).toBe(true);
    databases.run(app, "INSERT INTO device_value (key, value) VALUES ('deviceId', ?)", ['""']);
    expect(isNewAppDatabase(data)).toBe(true);
    databases.run(app, "UPDATE device_value SET value = ? WHERE key = 'deviceId'", [JSON.stringify("d1a2b3c4d5e6f")]);
    expect(isNewAppDatabase(data)).toBe(false);
    databases.closeAll();
    expect(isNewAppDatabase(data)).toBe(false);
  });

  it("read a database another program holds for a moment again, so a scanner's lock never costs a live space its key", () => {
    const data = folder();
    const databases = createDatabases(data);
    const app = databases.open("app");
    databases.exec(app, "CREATE TABLE device_value (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    databases.run(app, "INSERT INTO device_value (key, value) VALUES ('deviceId', ?)", [JSON.stringify("d1a2b3c4d5e6f")]);
    databases.closeAll();
    // Another connection keeps the file locked (as a scanner or backup tool holding it does) until the first pause.
    const holder = new DatabaseSync(join(data, "studium.db"));
    holder.exec("PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE; UPDATE device_value SET value = value; COMMIT;");
    const pauses: number[] = [];
    expect(isNewAppDatabase(data, (ms) => (pauses.push(ms), holder.isOpen && holder.close()))).toBe(false);
    expect(pauses).toHaveLength(1);
    // Held for good: after its reads it counts as unreadable, which is not new: a lock must never cost a live space its key.
    const forGood = new DatabaseSync(join(data, "studium.db"));
    forGood.exec("PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE; UPDATE device_value SET value = value; COMMIT;");
    pauses.length = 0;
    expect(appDatabaseState(data, (ms) => void pauses.push(ms))).toBe("unreadable");
    expect(isNewAppDatabase(data, () => undefined)).toBe(false);
    expect(pauses.length).toBeGreaterThan(3);
    forGood.close();
    // A file that is no database at all is unreadable too, never a new install.
    const damaged = folder();
    writeFileSync(join(damaged, "studium.db"), "not a database, but the student's data may be in it ".repeat(100));
    expect(appDatabaseState(damaged, () => undefined)).toBe("unreadable");
    expect(isNewAppDatabase(damaged, () => undefined)).toBe(false);
  });

  it("opens only its two files", () => {
    const databases = createDatabases(folder());
    expect(() => databases.open("../../evil" as "app")).toThrow();
  });
});

describe("the secrets", () => {
  it("are on disk only as ciphertext: the file holds no password, user name or feed link", async () => {
    const file = join(folder(), "secrets.json");
    const vault = createVault(file, testCipher());
    await vault.set(PASSWORD_KEY, "Sentinel-Geheim-4711");
    await vault.set("uni.username", "abc12345");
    await vault.set("feed.ilias-calendar", "https://ovidius.uni-tuebingen.de/calendar.php?token=geheim");
    const onDisk = readFileSync(file, "utf8");
    for (const plain of ["Sentinel-Geheim-4711", "abc12345", "geheim", "ovidius"]) expect(onDisk).not.toContain(plain);
    expect(await vault.get(PASSWORD_KEY)).toBe("Sentinel-Geheim-4711");
  });

  it("are written again after a write the disk refused: one refusal doesn't fail every later write", async () => {
    const file = join(folder(), "secrets.json");
    const cipher = testCipher();
    const vault = createVault(file, cipher);
    // The disk refuses the next write: a folder holds its temporary file's name.
    mkdirSync(`${file}.new`);
    await expect(vault.set("uni.username", "abc12345")).rejects.toThrow();
    rmSync(`${file}.new`, { recursive: true });
    await vault.set("feed.ilias-calendar", "https://example.invalid/feed");
    // The refused item's caller got the error and the item went back, so nothing on disk differs from what was confirmed.
    expect(await createVault(file, cipher).get("feed.ilias-calendar")).toBe("https://example.invalid/feed");
    expect(await createVault(file, cipher).get("uni.username")).toBeNull();
    expect(await vault.get("uni.username")).toBeNull();
  });

  it("survive a restart, and read as none when sealed by another key (another Windows user or PC)", async () => {
    const file = join(folder(), "secrets.json");
    const cipher = testCipher();
    await createVault(file, cipher).set("uni.username", "abc12345");
    expect(await createVault(file, cipher).get("uni.username")).toBe("abc12345");
    expect(await createVault(file, testCipher()).get("uni.username")).toBeNull();
  });

  it("give the renderer a placeholder for the stored password, never the password, and start the login rules over on a new one", async () => {
    const vault = createVault(join(folder(), "secrets.json"), testCipher());
    let resets = 0;
    const renderer = rendererSecrets(vault, "PLACEHOLDER", async () => void resets++);
    expect(await renderer.get(PASSWORD_KEY)).toBeNull();
    await renderer.set(PASSWORD_KEY, "Sentinel-Geheim-4711");
    expect(await renderer.get(PASSWORD_KEY)).toBe("PLACEHOLDER");
    await renderer.set(PASSWORD_KEY, "PLACEHOLDER");
    expect(await vault.get(PASSWORD_KEY)).toBe("Sentinel-Geheim-4711");
    expect(resets).toBe(1);
    await expect(renderer.get("../x")).rejects.toThrow();
  });
});
