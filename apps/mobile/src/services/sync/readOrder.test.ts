/**
 * The order a sync reads in. Through a backend whose reads are slow requests that end at a time (the relay, `newsFirst`), files
 * read again at every sync (read in part: their mark is no version) come after the files that may hold news, each group in the
 * listing's order; before, they came in the listing's order, so slow reads of them at its front could take the relay's 45 s at
 * every sync. iCloud reads in the listing's order, as before.
 */
import { describe, expect, it } from "vitest";
import { encodeStateFile, STATE_FILE } from "@studium-autopilot/core";
import type { SyncBackend, SyncFile } from "./backend";
import { readChanged } from "./syncFiles";

const listed: SyncFile[] = ["dPart1", "dNew2", "dPart3", "dChanged4", "dSame5"].map((device) => ({ device, name: STATE_FILE, version: "7" }));
/** dPart1 and dPart3 read in part, dChanged4 read at an older version, dSame5 at this one, dNew2 never. */
const marks = { "dPart1/state.json": "", "dPart3/state.json": "", "dChanged4/state.json": "3", "dSame5/state.json": "7" };

async function readOrder(newsFirst: boolean | undefined): Promise<string[]> {
  const order: string[] = [];
  const backend = {
    skipEchoWrites: newsFirst === true,
    ...(newsFirst === undefined ? {} : { newsFirst }),
    read: async (file: SyncFile) => {
      order.push(file.device);
      return { kind: "ok", text: encodeStateFile(file.device, []).text };
    },
  } as unknown as SyncBackend;
  await readChanged(backend, listed, marks, "dMe", { sha256: () => "", waitMs: () => 20_000 });
  return order;
}

describe("the order a sync reads files in", () => {
  it("through the relay: the files that may hold news first, then those read again at every sync, each as listed", async () => {
    expect(await readOrder(true)).toEqual(["dNew2", "dChanged4", "dPart1", "dPart3"]);
  });

  it("through iCloud: as listed", async () => {
    expect(await readOrder(undefined)).toEqual(["dPart1", "dNew2", "dPart3", "dChanged4"]);
    expect(await readOrder(false)).toEqual(["dPart1", "dNew2", "dPart3", "dChanged4"]);
  });
});
