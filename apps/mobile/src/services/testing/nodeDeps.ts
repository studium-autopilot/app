/**
 * Test support, imported only by tests: `AppStoreDeps` for Node. SQLite from `node:sqlite` (a file, so a test can restart the
 * store on the same database), files under a temporary directory, Keychain and notifications in memory, Node's crypto. The live
 * transport fails every request: tests run in demo mode or offline.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onTestFinished } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { UniError, type Transport } from "@studium-autopilot/uni";
import { openNodeDb } from "../../data/testing/nodeDb";
import { memorySecretStore, type SecretStore } from "../../native/credentials";
import { recordingNotifier } from "../../native/testing/recordingNotifier";
import { demoPageTexts } from "../../native/testing/demoPageTexts";
import { createNodeFiles, type NodeCloud } from "../../native/testing/nodeFiles";
import type { AppStoreDeps } from "../runtime";

const utf8 = new TextDecoder();

export const offlineTransport: Transport = {
  text: async (request) => {
    throw new UniError("network", { host: new URL(request.url).host });
  },
  download: async (request) => {
    throw new UniError("network", { host: new URL(request.url).host });
  },
  clearCookies: async () => undefined,
};

export interface TestEnvironment {
  root: string;
  dbPath: string;
  secrets: SecretStore;
  notifications: ReturnType<typeof recordingNotifier>;
  errors: unknown[];
  /** Whether evicted iCloud files download again (`nodeFiles.ts`). */
  cloud: NodeCloud;
  deps(clock: Clock): AppStoreDeps & { autoRefresh: boolean };
}

/** One app installation: database file, files and Keychain survive `deps()` being called again for a restart. */
export function createTestEnvironment(options: { persist?: boolean; secrets?: SecretStore } = {}): TestEnvironment {
  const root = mkdtempSync(join(tmpdir(), "studium-autopilot-"));
  // The folder holds the database and the demo downloads; it goes when the test ends (after afterEach has closed the stores).
  if (!options.persist) {
    onTestFinished(() => {
      try {
        rmSync(root, { recursive: true, force: true, maxRetries: 3 });
      } catch {
        // A store left open keeps its files locked on Windows; the system cleans its temporary folder.
      }
    });
  }
  const dbPath = join(root, "app.db");
  const secrets = options.secrets ?? memorySecretStore();
  const notifications = recordingNotifier("undetermined");
  const errors: unknown[] = [];
  const cloud: NodeCloud = { reachable: true };
  let seed = 1;
  return {
    root,
    dbPath,
    secrets,
    notifications,
    errors,
    cloud,
    deps: (clock) => {
      const files = createNodeFiles(root, cloud);
      return {
        clock,
        openDb: async () => openNodeDb(dbPath),
        openSearchDb: async () => openNodeDb(join(root, "search.db")),
        secrets,
        transport: offlineTransport,
        centralGet: async () => {
          throw new Error("offline");
        },
        sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
        utf8: (bytes) => utf8.decode(bytes),
        files,
        pageTexts: demoPageTexts(files.uri),
        notifier: notifications.notifier,
        // Deterministic per environment (a Lehmer generator), so test runs repeat.
        random: () => (seed = (seed * 48271) % 2147483647) / 2147483647,
        inForeground: () => true,
        appVersion: "test",
        sleep: async () => undefined,
        autoRefresh: false,
        onError: (error) => void errors.push(error),
      };
    },
  };
}
