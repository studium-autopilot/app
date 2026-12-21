/**
 * Secrets on a device live only in expo-secure-store (the iOS Keychain, Android's Keystore-sealed store): never in the page's
 * memory, which the web harness's `memorySecretStore` is. A device that held them there would forget the login and the relay's
 * keys at every launch, and a test that runs on memory would prove nothing of the device. So no module an iOS or Android build
 * bundles calls it: the walk resolves imports as Metro does for that platform, from every screen the router bundles.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

const MOBILE = resolve(__dirname, "../..");
const EXTENSIONS = [".ts", ".tsx", ".js", ".jsx"];

function filesUnder(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

/** What Metro takes for `base` on `platform`: the platform's file, then `.native` (not on the web), then the plain one. */
function resolveModule(base: string, platform: string): string | null {
  const suffixes = platform === "web" ? [`.${platform}`, ""] : [`.${platform}`, ".native", ""];
  for (const stem of [base, join(base, "index")]) {
    for (const suffix of suffixes) {
      for (const extension of EXTENSIONS) {
        if (existsSync(stem + suffix + extension)) return stem + suffix + extension;
      }
    }
  }
  return null;
}

/** Every file of the app's own code a build for `platform` bundles, from the router's screens. */
function bundled(platform: string): Set<string> {
  const roots = filesUnder(join(MOBILE, "app")).filter(
    (path) => /\.tsx?$/.test(path) && !/\.(web|ios|android)\.tsx?$/.test(path) && !path.includes(".test."),
  );
  const seen = new Set<string>();
  const queue = roots
    .map((path) => resolveModule(path.replace(/\.tsx?$/, ""), platform))
    .filter((path): path is string => path !== null);
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(file, "utf8");
    for (const [, specifier] of source.matchAll(/(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g)) {
      const base = specifier!.startsWith("@/")
        ? join(MOBILE, "src", specifier!.slice(2))
        : specifier!.startsWith(".")
          ? resolve(dirname(file), specifier!)
          : null;
      const target = base && resolveModule(base, platform);
      if (target && target.startsWith(MOBILE) && !target.includes("node_modules")) queue.push(target);
    }
  }
  return seen;
}

/** The bundled files that call the memory store (its definition in `credentials.ts` is no call). */
function callers(platform: string): string[] {
  return [...bundled(platform)]
    .filter((file) =>
      /\bmemorySecretStore\s*\(/.test(readFileSync(file, "utf8").replace(/export function memorySecretStore\s*\(/, "")),
    )
    .map((file) => relative(MOBILE, file).replaceAll("\\", "/"));
}

describe("secrets on a device", () => {
  it.each(["ios", "android"])(
    "never go to memory: no module a %s build bundles calls memorySecretStore",
    (platform) => {
      const files = bundled(platform);
      // The walk reaches the device's deps and its secret store, so an empty answer means something.
      expect([...files].map((file) => relative(MOBILE, file).replaceAll("\\", "/"))).toEqual(
        expect.arrayContaining(["src/native/expoDeps.ts", "src/native/expoSecrets.ts", "src/native/credentials.ts"]),
      );
      expect(callers(platform)).toEqual([]);
    },
  );

  it("the walk finds the web harness's memory store, so it would find one on a device", () => {
    expect(callers("web")).toContain("src/native/expoDeps.web.ts");
  });

  it("go through expo-secure-store with the device-only option, every read and write", async () => {
    const calls: string[] = [];
    vi.doMock("expo-secure-store", () => ({
      AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: "afterFirstUnlockThisDeviceOnly",
      getItemAsync: async (key: string, options: { keychainAccessible: string }) => {
        calls.push(`get ${key} ${options.keychainAccessible}`);
        return "v";
      },
      setItemAsync: async (key: string, value: string, options: { keychainAccessible: string }) =>
        void calls.push(`set ${key}=${value} ${options.keychainAccessible}`),
      deleteItemAsync: async (key: string, options: { keychainAccessible: string }) =>
        void calls.push(`delete ${key} ${options.keychainAccessible}`),
    }));
    const { createKeychainStore } = await import("./expoSecrets");
    const store = createKeychainStore();
    await store.set("relay.space", "s");
    await store.get("relay.space");
    await store.delete("relay.space");
    expect(calls).toEqual([
      "set relay.space=s afterFirstUnlockThisDeviceOnly",
      "get relay.space afterFirstUnlockThisDeviceOnly",
      "delete relay.space afterFirstUnlockThisDeviceOnly",
    ]);
    vi.doUnmock("expo-secure-store");
  });
});
