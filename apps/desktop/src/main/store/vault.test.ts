import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { INITIAL_LOGIN_STATE } from "@studium-autopilot/uni";
import { loginStateFile } from "./loginStateFile";
import { createVault, type Cipher } from "./secrets";
import type * as FsPromises from "node:fs/promises";

/** What the disk does next: a read Windows refuses for a moment (a scanner holding the file), a write that fails. */
const disk = vi.hoisted(() => ({ refuseRead: 0, refuseWrite: 0, slowRename: 0 }));
vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof FsPromises>();
  return {
    ...real,
    readFile: (async (...args: Parameters<typeof real.readFile>) => {
      if (disk.refuseRead > 0 && (disk.refuseRead -= 1) >= 0) throw Object.assign(new Error("resource busy or locked"), { code: "EBUSY" });
      return real.readFile(...args);
    }) as typeof real.readFile,
    writeFile: (async (...args: Parameters<typeof real.writeFile>) => {
      if (disk.refuseWrite > 0 && (disk.refuseWrite -= 1) >= 0) throw Object.assign(new Error("access denied"), { code: "EACCES" });
      return real.writeFile(...args);
    }) as typeof real.writeFile,
    rename: (async (from: string, to: string) => {
      if (disk.slowRename > 0) await new Promise((resolve) => setTimeout(resolve, disk.slowRename));
      return real.rename(from, to);
    }) as typeof real.rename,
  };
});

const plainCipher: Cipher = {
  encrypt: async (plain) => new Uint8Array(Buffer.from(`sealed:${plain}`, "utf8")),
  decrypt: async (sealed) => Buffer.from(sealed).toString("utf8").slice("sealed:".length),
};

let base = "";
afterEach(() => {
  Object.assign(disk, { refuseRead: 0, refuseWrite: 0, slowRename: 0 });
  if (base) rmSync(base, { recursive: true, force: true });
});
const fileIn = () => join((base = mkdtempSync(join(tmpdir(), "sa-desktop-vault-"))), "secrets.json");

describe("the vault", () => {
  it("never writes over a file it couldn't read: a scanner's lock costs no secret", async () => {
    const file = fileIn();
    await createVault(file, plainCipher).set("relay.space", "S und T");
    const vault = createVault(file, plainCipher);
    disk.refuseRead = 1;
    await expect(vault.set("uni.username", "abc12345")).rejects.toThrow(/busy/);
    expect(JSON.parse(readFileSync(file, "utf8"))).toHaveProperty(["relay.space"]);
    // The next call reads the file again.
    await vault.set("uni.username", "abc12345");
    expect(await vault.get("relay.space")).toBe("S und T");
    expect(await vault.get("uni.username")).toBe("abc12345");
  });

  it("reads the file once for callers at once", async () => {
    const file = fileIn();
    await createVault(file, plainCipher).set("a", "1");
    const vault = createVault(file, plainCipher);
    await Promise.all([vault.set("b", "2"), vault.set("c", "3"), vault.get("a")]);
    expect(Object.keys(JSON.parse(readFileSync(file, "utf8"))).sort()).toEqual(["a", "b", "c"]);
  });

  it("takes keys such as __proto__ and constructor as items, never as the object's own", async () => {
    const file = fileIn();
    writeFileSync(file, JSON.stringify({ constructor: Buffer.from("sealed:x").toString("base64") }));
    const vault = createVault(file, plainCipher);
    expect(await vault.get("constructor")).toBe("x");
    expect(await vault.get("toString")).toBeNull();
    await vault.delete("hasOwnProperty");
    await vault.set("__proto__", "y");
    expect(await createVault(file, plainCipher).get("__proto__")).toBe("y");
  });

  it("goes back to what it held when a write fails, so memory never holds what the disk doesn't", async () => {
    const file = fileIn();
    const vault = createVault(file, plainCipher);
    await vault.set("uni.username", "alt");
    disk.refuseWrite = 1;
    await expect(vault.set("uni.username", "neu")).rejects.toThrow(/denied/);
    expect(await vault.get("uni.username")).toBe("alt");
    disk.refuseWrite = 1;
    await expect(vault.delete("uni.username")).rejects.toThrow(/denied/);
    expect(await vault.get("uni.username")).toBe("alt");
  });
});

describe("the login state file", () => {
  it("writes one state at a time, so two saves at once leave the later one whole", async () => {
    const store = loginStateFile(fileIn());
    disk.slowRename = 20;
    const first = { ...INITIAL_LOGIN_STATE, rejectedAt: 1 };
    const second = { ...INITIAL_LOGIN_STATE, rejectedAt: 2 };
    await Promise.all([store.save(first), store.save(second)]);
    expect((await store.load()).rejectedAt).toBe(2);
  });
});
