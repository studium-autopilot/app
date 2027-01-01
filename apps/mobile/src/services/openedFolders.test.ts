import { createRunQueue, type IliasClient } from "@studium-autopilot/uni";
import { beforeEach, expect, it, vi } from "vitest";
import type { Runtime } from "./runtime";

/** What each short sync does, in turn; it sees the folders that are still to be read. */
const syncs = vi.hoisted(() => ({ next: [] as (() => void)[], saw: [] as string[][] }));
vi.mock("@studium-autopilot/uni", async (original) => ({
  ...(await original<object>()),
  syncDocuments: async ({ opened }: { opened: ReadonlySet<string> }) => {
    syncs.saw.push([...opened]);
    syncs.next.shift()?.();
    return { changed: 0, downloaded: 0, deletedByStudent: 0 };
  },
}));
vi.mock("./documents", () => ({
  settleContainer: async () => true,
  syncDeps: (rt: Runtime) => ({ opened: rt.docs.opened }),
  refreshDocumentsView: async () => undefined,
}));
vi.mock("./documentStorage", () => ({ storageInPlace: async () => true }));

const { visitFolders } = await import("./openedFolders");

const client = {} as IliasClient;
const runtime = () =>
  ({
    docs: { opened: new Set(), visits: new Set(), syncs: createRunQueue() },
    changed: () => undefined,
  }) as unknown as Runtime;
beforeEach(() => {
  syncs.next = [];
  syncs.saw = [];
});

it("leaves no folder to be read first by later refreshes when its own sync throws", async () => {
  const rt = runtime();
  syncs.next = [
    () => {
      throw new Error("disk full");
    },
  ];
  await expect(visitFolders(rt, client, ["20"])).rejects.toThrow("disk full");
  expect([rt.docs.opened.size, rt.docs.visits.size]).toEqual([0, 0]);
});

it("keeps a folder for a second visit with the very same list (bug: the first one's end took it for both)", async () => {
  const rt = runtime();
  const folders = ["20"];
  await Promise.all([visitFolders(rt, client, folders), visitFolders(rt, client, folders)]);
  expect(syncs.saw).toEqual([["20"], ["20"]]);
});

it("keeps a folder for a second visit that waits when the first one couldn't read it", async () => {
  const rt = runtime();
  await Promise.all([visitFolders(rt, client, ["20", "21"]), visitFolders(rt, client, ["20"])]);
  expect(syncs.saw).toEqual([["20", "21"], ["20"]]);
  expect([rt.docs.opened.size, rt.docs.visits.size]).toEqual([0, 0]);
});
