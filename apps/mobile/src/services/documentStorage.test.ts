import { expect, it } from "vitest";
import { createRunQueue } from "@studium-autopilot/uni";
import { settleStorage } from "./documentStorage";
import type { Runtime } from "./runtime";

it("moves no file while an opened folder's sync still loads into the old place", async () => {
  const order: string[] = [];
  const iCloud = {
    folder: async () => {
      order.push("move");
      throw new Error("far enough");
    },
  };
  const rt = {
    deps: { iCloud },
    device: { documentStorage: { chosen: "icloud", active: "device", account: null, moving: false, problem: null } },
    docs: { storageSettling: null, syncs: createRunQueue() },
  } as unknown as Runtime;
  let loaded = () => undefined as void;
  const loading = new Promise<void>((resolve) => (loaded = resolve));
  const sync = rt.docs.syncs(async () => {
    await loading;
    order.push("file");
  });
  const move = settleStorage(rt);
  await new Promise((resolve) => setTimeout(resolve, 0));
  loaded();
  await sync;
  await expect(move).rejects.toThrow("far enough");
  expect(order).toEqual(["file", "move"]);
});
