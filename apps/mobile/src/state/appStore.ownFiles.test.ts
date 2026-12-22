import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { ICloudDrive } from "../native/documentFiles";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

/** Monday 9 November 2026, 10:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 9, 9, 0);

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

function open(env: TestEnvironment, iCloud?: ICloudDrive): AppStoreHandle {
  const clock: Clock = { now: () => T0 };
  const store = createAppStore({ ...env.deps(clock), ...(iCloud ? { iCloud } : {}), autoRefresh: false });
  stores.push(store);
  return store;
}

/** What the document picker leaves: a copy in Caches, outside the student's folder. */
function picked(env: TestEnvironment, name: string, content: string): { uri: string; name: string } {
  const dir = join(env.root, "Caches", "DocumentPicker", String(Math.random()).slice(2));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), content);
  return { uri: pathToFileURL(join(dir, name)).href, name };
}

async function demo(store: AppStoreHandle): Promise<string> {
  await store.actions.account.saveUniLogin("demo", "x");
  await store.actions.account.refresh();
  const code = store.getSnapshot().documents.modules.find((module) => module.moduleCode)?.moduleCode;
  expect(code).toBeTruthy();
  return code ?? "";
}

describe("Datei hinzufügen", () => {
  it("puts the picked files into the module's folder as the student's: numbered when taken, kept by every sync and sign-out", async () => {
    const env = createTestEnvironment();
    const store = open(env);
    const code = await demo(store);
    const first = picked(env, "Altklausur WS25.pdf", "Altklausur");
    const second = picked(env, "Altklausur WS25.pdf", "Andere Altklausur");

    expect(await store.actions.documents.addOwnFiles(code, [first, second])).toEqual({
      kind: "done",
      added: [
        { name: "Altklausur WS25.pdf", renamed: false },
        { name: "Altklausur WS25 (2).pdf", renamed: true },
      ],
      failed: 0,
    });
    expect([first, second].some((file) => existsSync(fileURLToPath(file.uri)))).toBe(false);
    const added = await store.actions.documents.ownFiles(code);
    expect(added.map((file) => [file.name, file.folder])).toEqual([
      ["Altklausur WS25 (2).pdf", ""],
      ["Altklausur WS25.pdf", ""],
    ]);
    const folder = dirname(fileURLToPath(added[0]?.uri ?? ""));
    expect(folder).toBe(join(env.root, "Documents", added[0]?.path.split("/")[1] ?? ""));
    expect(readFileSync(join(folder, "Altklausur WS25.pdf"), "utf8")).toBe("Altklausur");
    expect(readFileSync(join(folder, "Altklausur WS25 (2).pdf"), "utf8")).toBe("Andere Altklausur");
    expect(await store.actions.documents.prepareOwnFile(added[0]?.path ?? "")).toBe("ready");

    // One the Files app put into a folder of the student's.
    mkdirSync(join(folder, "Fachschaft"));
    writeFileSync(join(folder, "Fachschaft", "Klausur 2024.pdf"), "Klausur 2024");
    const all = [
      ["Altklausur WS25 (2).pdf", ""],
      ["Altklausur WS25.pdf", ""],
      ["Klausur 2024.pdf", "Fachschaft"],
    ];
    expect((await store.actions.documents.ownFiles(code)).map((file) => [file.name, file.folder])).toEqual(all);

    await store.actions.account.refresh();
    expect((await store.actions.documents.ownFiles(code)).map((file) => [file.name, file.folder])).toEqual(all);
    await store.actions.account.removeUniLogin();
    expect(readFileSync(join(folder, "Altklausur WS25.pdf"), "utf8")).toBe("Altklausur");
    expect(readFileSync(join(folder, "Fachschaft", "Klausur 2024.pdf"), "utf8")).toBe("Klausur 2024");
  });

  it("puts them into the folder in iCloud Drive when the documents live there", async () => {
    const env = createTestEnvironment();
    const cloud = join(env.root, "iCloud a", "Documents");
    const iCloud: ICloudDrive = {
      folder: async () => {
        mkdirSync(cloud, { recursive: true });
        return { uri: pathToFileURL(cloud).href, account: "a" };
      },
      listed: async () => true,
      uploadProblem: async () => null,
    };
    const store = open(env, iCloud);
    await store.actions.settings.setDocumentStorage("icloud");
    const code = await demo(store);
    await store.actions.documents.addOwnFiles(code, [picked(env, "Scan.pdf", "Scan")]);
    const [scan] = await store.actions.documents.ownFiles(code);
    expect(fileURLToPath(scan?.uri ?? "").startsWith(cloud)).toBe(true);
    expect(readFileSync(fileURLToPath(scan?.uri ?? ""), "utf8")).toBe("Scan");
  });
});
