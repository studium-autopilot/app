import { createPlacing, mirrorEntry, type DocumentRow } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { openDocumentStore } from "../../data/documentRepo";
import { migrate } from "../../data/migrations";
import { openNodeDb } from "../../data/testing/nodeDb";
import type { Runtime } from "../runtime";
import { blobOf, diskEntries } from "./entries";

const row: DocumentRow = {
  id: "1001",
  courseId: "1000",
  parentId: "1000",
  type: "file",
  title: "Folien",
  url: "https://x",
  description: "",
  properties: ["pdf"],
  extension: "pdf",
  size: 1,
  modifiedDate: null,
  listing: "",
  position: 0,
  blockTitle: "",
  name: "Folien.pdf",
  firstSeenAt: 1,
  removedAt: null,
  file: "local",
  downloadStartedAt: null,
  sha256: "sha of first",
  bytes: 5,
  fileModifiedAt: 1,
  fileListing: "",
  downloadedAt: 1,
  oversize: false,
  failures: 0,
  retryAt: 0,
  deletedAt: null,
};

/** One file on the device. With `meanwhile`, a refresh changes its row so when it is read, and something else is at its path. */
async function device(text: string, meanwhile?: Partial<DocumentRow>) {
  const db = openNodeDb();
  await migrate(db);
  const store = await openDocumentStore(db);
  await store.putCourse({
    refId: "1000",
    type: "crs",
    title: "Kurs",
    description: "",
    moduleCode: null,
    position: 0,
    topFolder: "Kurs",
    subfolder: "",
    firstSeenAt: 1,
    removedAt: null,
    completeAt: 1,
  });
  await store.putContainer({
    id: "1000",
    courseId: "1000",
    parentId: null,
    type: "crs",
    title: "Kurs",
    description: "",
    pageDescription: "",
    name: "",
    position: 0,
    blockTitle: "",
    hint: "",
    removedAt: null,
    listedAt: 1,
    changedAt: null,
    intervalMs: 1,
    nextVisitAt: 1,
    failures: 0,
    problem: null,
    page: [],
    listingVersion: 1,
  });
  await store.putDocument(row);
  const placing = createPlacing();
  const disk = { text };
  const read = () => {
    if (meanwhile) {
      disk.text = "next";
      // As a download does it: the file is in place before its row says so.
      void placing.local(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        await store.putDocument({ ...row, ...meanwhile });
      });
    }
    return disk.text;
  };
  return {
    device: { mirror: { hashes: {} } },
    docs: { store, placing },
    deps: {
      sha256: async (bytes: Uint8Array) => `sha of ${new TextDecoder().decode(bytes)}`,
      files: {
        stat: async () => ({ size: 5, modifiedAt: 2 }),
        hashFile: async () => `sha of ${read()}`,
        readBytes: async () => new TextEncoder().encode(read()),
      },
    },
  } as unknown as Runtime;
}

describe("the files of a push", () => {
  it("are the student's where they wrote into one", async () => {
    const rt = await device("notes");
    const { entries } = await diskEntries(rt);
    expect(entries).toMatchObject([{ id: "1001", sha256: "sha of notes", edited: true, downloadedAt: 1 }]);
    const [entry] = entries;
    expect(entry && (await blobOf(rt, { ...entry, sha256: "sha of fewer notes" }, {}))?.entry).toEqual(entry);
  });

  it.each([
    ["ILIAS's next version", { sha256: "sha of next", fileModifiedAt: 2, downloadedAt: 2 }],
    ["the file that has its name after ILIAS renamed it", { name: "Folien Teil 1.pdf" }],
  ])("never take %s for the student's notes when a refresh runs meanwhile", async (_, refresh) => {
    const listing = await diskEntries(await device("first", refresh));
    expect(listing).toMatchObject({ entries: [], hashes: {} });

    const [first] = (await diskEntries(await device("first"))).entries;
    expect(first).toMatchObject({ sha256: "sha of first", edited: false });
    const hashes = {};
    const entry = first && mirrorEntry(first, { sha256: first.sha256, size: first.size });
    expect(entry && (await blobOf(await device("first", refresh), entry, hashes))).toBeNull();
    expect(hashes).toEqual({});
  });
});
