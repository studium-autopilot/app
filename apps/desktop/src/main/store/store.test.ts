import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createDatabases } from "./database";
import { PASSWORD_KEY, createVault, rendererSecrets, storedLogin, storedPassword, type Cipher } from "./secrets";

const folders: string[] = [];
const folder = () => {
  const made = mkdtempSync(join(tmpdir(), "sa-desktop-store-"));
  folders.push(made);
  return made;
};
afterEach(() => folders.splice(0).forEach((made) => rmSync(made, { recursive: true, force: true })));

function testCipher(): Cipher {
  const key = randomBytes(32);
  return {
    encrypt: async (plain) => {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      const out = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
      return new Uint8Array(Buffer.concat([iv, cipher.getAuthTag(), out]));
    },
    decrypt: async (sealed) => {
      const bytes = Buffer.from(sealed);
      const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
      decipher.setAuthTag(bytes.subarray(12, 28));
      return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
    },
  };
}

describe("database confinement and secret vault", () => {
  it("opens only app/search DBs and stores secrets as ciphertext, giving the renderer only a placeholder for the password", async () => {
    const databases = createDatabases(folder());
    expect(() => databases.open("../../evil" as "app")).toThrow();
    databases.closeAll();

    const file = join(folder(), "secrets.json");
    const cipher = testCipher();
    const vault = createVault(file, cipher);
    let resets = 0;
    const renderer = rendererSecrets(vault, "PLACEHOLDER", async () => void resets++);
    await renderer.set(PASSWORD_KEY, "Sentinel-Geheim-4711");
    await renderer.set("uni.username", "abc12345");
    const onDisk = readFileSync(file, "utf8");
    expect(onDisk).not.toContain("Sentinel-Geheim-4711");
    expect(onDisk).not.toContain("abc12345");
    expect(await renderer.get(PASSWORD_KEY)).toBe("PLACEHOLDER");
    expect(await vault.get(PASSWORD_KEY)).toBe("Sentinel-Geheim-4711");
    expect(await createVault(file, testCipher()).get("uni.username")).toBeNull();
    expect(resets).toBe(1);
    await expect(renderer.get("../x")).rejects.toThrow();
    await vault.set("uni.session", "[]");
    for (const key of ["uni.session", "UNI.Session"]) await expect(renderer.get(key)).rejects.toThrow("main process");
  });

  it("gives the login an earlier version stored, its password only for its own user name", async () => {
    const file = join(folder(), "secrets.json");
    const cipher = testCipher();
    // The file as the app before wrote it: each value sealed on its own, under these two names.
    const sealed = async (plain: string) => Buffer.from(await cipher.encrypt(plain)).toString("base64");
    const before = { "uni.username": await sealed("zxabc01"), "uni.password": await sealed("first") };
    writeFileSync(file, JSON.stringify(before));
    const vault = createVault(file, cipher);
    expect(await storedLogin(vault)).toEqual({ username: "zxabc01", password: "first" });
    expect(await storedPassword(vault, "zxabc01")).toBe("first");
    expect(await storedPassword(vault, "zxabc02")).toBeNull();
    expect(await storedPassword(vault, "")).toBeNull();
    // Another account is stored while this one's login is read.
    const get = async (key: string) => {
      const value = await vault.get(key);
      if (key === PASSWORD_KEY) await vault.set("uni.username", "zxabc02");
      return value;
    };
    expect(await storedLogin({ ...vault, get })).toBeNull();
    await vault.delete("uni.username");
    expect(await storedPassword(vault, "zxabc01")).toBeNull();
    expect(await storedPassword(vault, "")).toBeNull();
  });

  it("gives the login an earlier version stored, its password only for its own user name", async () => {
    const file = join(folder(), "secrets.json");
    const cipher = testCipher();
    // The file as the app before wrote it: each value sealed on its own, under these two names.
    const sealed = async (plain: string) => Buffer.from(await cipher.encrypt(plain)).toString("base64");
    const before = { "uni.username": await sealed("zxabc01"), "uni.password": await sealed("first") };
    writeFileSync(file, JSON.stringify(before));
    const vault = createVault(file, cipher);
    expect(await storedLogin(vault)).toEqual({ username: "zxabc01", password: "first" });
    expect(await storedPassword(vault, "zxabc01")).toBe("first");
    expect(await storedPassword(vault, "zxabc02")).toBeNull();
    expect(await storedPassword(vault, "")).toBeNull();
    // Another account is stored while this one's login is read.
    const get = async (key: string) => {
      const value = await vault.get(key);
      if (key === PASSWORD_KEY) await vault.set("uni.username", "zxabc02");
      return value;
    };
    expect(await storedLogin({ ...vault, get })).toBeNull();
    await vault.delete("uni.username");
    expect(await storedPassword(vault, "zxabc01")).toBeNull();
    expect(await storedPassword(vault, "")).toBeNull();
  });
});
