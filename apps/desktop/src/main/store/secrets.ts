/**
 * Secrets on this PC: the university login, the calendar feed links, the Postfach's address, as the Keychain holds them on the
 * phone. Each value is encrypted with Electron's `safeStorage` (Windows DPAPI: readable by this Windows user on this PC only) and
 * kept in one JSON file of base64 ciphertexts in the app-data folder; nothing in it is readable without the user's login.
 *
 * The stored university password never goes to the renderer: reading it there gives a placeholder (`uni/password.ts` swaps it
 * back inside the login form POST only). Saving a new one starts the main process's login rules over. The same holds for the password
 * of the student's own server (`ownServer.ts` swaps it back); deleting that one also forgets the addresses they confirmed.
 */
import { readFile, rename, writeFile } from "node:fs/promises";
import { MAIN_PROCESS_SECRET } from "@studium-autopilot/bridge";
import type { StoredLogin } from "../mail/line";

/** `safeStorage`'s async half; tests pass their own. */
export interface Cipher {
  encrypt(plain: string): Promise<Uint8Array>;
  decrypt(sealed: Uint8Array): Promise<string>;
}

export interface Vault {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export const PASSWORD_KEY = "uni.password";
/** The stored user name: the mail gate sends the stored password with it only (`mail/line.ts`). */
export const USERNAME_KEY = "uni.username";
/** The password of the student's own server (`services/mirror/keychain.ts`), and the addresses they confirmed it for (`ownServer.ts`). */
export const MIRROR_PASSWORD_KEY = "mirror.password";
export const MIRROR_ADDRESSES_KEY = "main.mirror-addresses";
export const SECRET_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,100}$/;
export const MAX_SECRET_VALUE = 64 * 1024;
export const MAIN_SECRET_ERROR = "the main process's own secrets stay there: use its channels";

export function checkKey(key: unknown): string {
  if (typeof key !== "string" || !SECRET_KEY_PATTERN.test(key)) throw new TypeError("bad secret key");
  return key;
}

/** The file's items as a map without a prototype: a key such as `__proto__` or `constructor` is an item like any other. */
function itemsOf(text: string): Record<string, string> {
  const items = Object.create(null) as Record<string, string>;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Damaged (it is only ever replaced whole, so not by a crash): nothing in it can be read, and the next write replaces it.
    return items;
  }
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    for (const [key, value] of Object.entries(parsed)) if (typeof value === "string") items[key] = value;
  }
  return items;
}

export function createVault(file: string, cipher: Cipher): Vault {
  // One read of the file for all callers at once; a read that failed (the file held by a scanner) is tried again by the next call.
  let loading: Promise<Record<string, string>> | null = null;
  // One write at a time, each a whole new file renamed over the old one: a crash leaves the old or the new, never half.
  let writing: Promise<void> = Promise.resolve();

  const read = async (): Promise<Record<string, string>> => {
    try {
      return itemsOf(await readFile(file, "utf8"));
    } catch (error) {
      // Only a missing file is an empty vault: one Windows won't let us read now must never be written over as if it were.
      if ((error as NodeJS.ErrnoException | null)?.code === "ENOENT")
        return Object.create(null) as Record<string, string>;
      throw error;
    }
  };
  const load = (): Promise<Record<string, string>> => {
    loading ??= read().catch((error: unknown) => {
      loading = null;
      throw error;
    });
    return loading;
  };
  /** Writes the vault; when that fails the item goes back to what it was, unless a later call changed it meanwhile. */
  const change = async (all: Record<string, string>, key: string, value: string | undefined): Promise<void> => {
    const had = Object.hasOwn(all, key);
    const before = all[key];
    if (value === undefined) delete all[key];
    else all[key] = value;
    try {
      await save(all);
    } catch (error) {
      if (all[key] === value) {
        if (had) all[key] = before as string;
        else delete all[key];
      }
      throw error;
    }
  };
  const save = (entries: Record<string, string>): Promise<void> => {
    const snapshot = JSON.stringify(entries);
    // After the last write failed (its caller got the error) this one runs all the same: one refusal fails no later write.
    writing = writing
      .catch(() => undefined)
      .then(async () => {
        await writeFile(`${file}.new`, snapshot, "utf8");
        await rename(`${file}.new`, file);
      });
    return writing;
  };

  return {
    async get(key) {
      const all = await load();
      const checked = checkKey(key);
      if (!Object.hasOwn(all, checked)) return null;
      const sealed = all[checked] as string;
      try {
        return await cipher.decrypt(new Uint8Array(Buffer.from(sealed, "base64")));
      } catch {
        // Sealed by another Windows user or PC (a copied profile): as if nothing were stored.
        return null;
      }
    },
    async set(key, value) {
      if (typeof value !== "string" || value.length > MAX_SECRET_VALUE) throw new TypeError("bad secret value");
      const checked = checkKey(key);
      const sealed = Buffer.from(await cipher.encrypt(value)).toString("base64");
      await change(await load(), checked, sealed);
    },
    async delete(key) {
      const all = await load();
      const checked = checkKey(key);
      if (!Object.hasOwn(all, checked)) return;
      await change(all, checked, undefined);
    },
  };
}

/**
 * A key the renderer may name: any but the sync relay's (`relay.space` holds S and the device token T, docs/desktop.md › Sync
 * relay), which only `relay/mainRelay.ts` reads and writes, and `ownServer.ts`'s addresses, in either letter case.
 */
function rendererKey(key: unknown): string {
  const checked = checkKey(key);
  if (MAIN_PROCESS_SECRET.test(checked)) throw new TypeError(MAIN_SECRET_ERROR);
  return checked;
}

/** What the renderer gets: the vault without the main process's own items, with both passwords behind the placeholder. */
export function rendererSecrets(vault: Vault, placeholder: string, onPasswordSaved: () => Promise<void>): Vault {
  return {
    async get(key) {
      const checked = rendererKey(key);
      const value = await vault.get(checked);
      return (checked === PASSWORD_KEY || checked === MIRROR_PASSWORD_KEY) && value ? placeholder : value;
    },
    async set(key, value) {
      // The placeholder back (a save of what was read) keeps the stored password.
      if (value === placeholder) return;
      if (rendererKey(key) === PASSWORD_KEY) {
        await vault.set(key, value);
        await onPasswordSaved();
        return;
      }
      await vault.set(key, value);
    },
    async delete(key) {
      const checked = rendererKey(key);
      await vault.delete(checked);
      if (checked === PASSWORD_KEY) await onPasswordSaved();
      if (checked === MIRROR_PASSWORD_KEY) await vault.delete(MIRROR_ADDRESSES_KEY);
    },
  };
}

/**
 * The stored login, or null without one. The name is read before and after the password: while another account is stored, the
 * password read in between may be either one's.
 */
export async function storedLogin(vault: Vault): Promise<StoredLogin | null> {
  const username = await vault.get(USERNAME_KEY);
  const password = await vault.get(PASSWORD_KEY);
  const unchanged = (await vault.get(USERNAME_KEY)) === username;
  return username && password && unchanged ? { username, password } : null;
}

/** The stored password for this user name; null when it was stored with another, or none is stored. */
export async function storedPassword(vault: Vault, userName: string): Promise<string | null> {
  const login = await storedLogin(vault);
  return login?.username.trim() === userName.trim() ? login.password : null;
}
