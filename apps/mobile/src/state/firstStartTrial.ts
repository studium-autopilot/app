/**
 * Only on the branch trial/tabs: the store behind "Ersten Start ansehen (Test)". A second store of the app's own kind, a new
 * student's, in which every way out ends in memory: the databases, files, the Keychain's stand-in and the central data's bundled
 * copy. It has no iCloud, sync, relay, connector, mirror, mail, widgets, backup or notifications, and its university is the
 * demo's, which takes any login. Nothing here imports the app's own store or a module that stores or sends
 * (`firstStartTrial.test.ts` holds that).
 */
import { systemClock, type Clock } from "@studium-autopilot/core";
import { createDemoTransport, DEMO_USERNAME } from "@studium-autopilot/demo";
import type { Transport } from "@studium-autopilot/uni";
import { openMemoryDb } from "../data/memoryDb";
import type { SecretStore } from "../native/credentials";
import { secureRandom, sha256 } from "../native/crypto";
import { bundledCentralGet } from "../native/webCentral";
import { createWebFiles } from "../native/webFiles";
import { createAppStore, type AppStoreDeps, type AppStoreHandle } from "./appStore";

/** In the Keychain's place, and never a secret in it: a typed password is dropped, and the demo's university takes any. */
function noSecrets(): SecretStore {
  const kept = new Map<string, string>();
  return {
    get: async (key) => kept.get(key) ?? null,
    set: async (key, value) => void kept.set(key, /password/i.test(key) ? "demo" : value),
    delete: async (key) => void kept.delete(key),
  };
}

const FIELD = { j_username: DEMO_USERNAME, j_password: "demo" } as const;

/** The demo's university, which knows one student: whoever signs in here is that one, and what was typed goes no further. */
function anyLogin(demo: Transport): Transport {
  const asDemo = (body: string): string =>
    body
      .split("&")
      .map((field) => {
        const name = field.split("=")[0] ?? "";
        return name in FIELD ? `${name}=${FIELD[name as keyof typeof FIELD]}` : field;
      })
      .join("&");
  return {
    text: (request) => demo.text(request.body === null ? request : { ...request, body: asDemo(request.body) }),
    download: (request) => demo.download(request),
    clearCookies: (hosts) => demo.clearCookies(hosts),
  };
}

export function firstStartTrialDeps(clock: Clock = systemClock): AppStoreDeps {
  const files = createWebFiles(sha256);
  const utf8 = new TextDecoder();
  return {
    clock,
    openDb: openMemoryDb,
    openSearchDb: openMemoryDb,
    secrets: noSecrets(),
    transport: anyLogin(
      createDemoTransport({
        clock,
        writeFile: (destination, bytes) => files.writeBytes(destination, bytes),
      }),
    ),
    centralGet: bundledCentralGet(sha256),
    sha256,
    utf8: (bytes) => utf8.decode(bytes),
    files,
    notifier: {
      permission: async () => "denied",
      request: async () => "denied",
      replaceScheduled: async () => undefined,
      present: async () => undefined,
    },
    random: secureRandom,
    inForeground: () => true,
    appVersion: "test",
  };
}

export const createFirstStartTrial = (): AppStoreHandle => createAppStore(firstStartTrialDeps());
