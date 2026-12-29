/** The consent a device agreed to, through a reconnect whose question doesn't show it, and to own pages on their own. */
import { afterEach, expect, it } from "vitest";
import { RELAY_DEFAULTS } from "../../data/deviceRepo";
import { ownRows } from "../sync/syncFiles";
import type { Runtime } from "../runtime";
import { addBoard } from "../../data/boardRepo";
import { syncedTx } from "../../data/testing/syncedTx";
import { closeDevices, mathe, NOON } from "../testing/cardsDevice";
import { demoBoards } from "@studium-autopilot/demo";
import { setRelay } from "./common";
import { RELAY_PAGES_CONSENT_VERSION, type RelayKeeper } from "./keeper";
import { agreeToPages, reconnectRelay } from "./setup";

afterEach(closeDevices);

const OLDER = { version: RELAY_PAGES_CONSENT_VERSION - 1, at: 1 };

/** A device with a page in use and the relay on since before pages; `reconnect`: what its keeper can. */
async function device(keeper: Partial<RelayKeeper>): Promise<Runtime> {
  const { rt } = await mathe();
  const [thesis] = demoBoards({ now: () => NOON }, ["thesis"]);
  await addBoard(syncedTx(rt.db), thesis!, { at: NOON, by: "d" });
  Object.assign(rt.deps, { relay: {}, relaySetup: { canCreate: () => true, ...keeper } });
  await setRelay(rt, { ...RELAY_DEFAULTS, on: true, consent: OLDER });
  return rt;
}
const pagesGo = async (rt: Runtime) => (await ownRows(rt, "relay")).some((row) => row.kind === "board");

const KEEPERS: Record<string, Partial<RelayKeeper>> = {
  "with the new space first": { reconnect: () => Promise.resolve({ kind: "ok" }) },
  "with the old one deleted first": {
    deleteSpace: () => Promise.resolve({ kind: "ok" }),
    create: () => Promise.resolve({ kind: "created" }),
  },
};

it.each(Object.keys(KEEPERS))("a reconnect %s sends no page the student never agreed to send", async (way) => {
  const rt = await device(KEEPERS[way]!);
  expect(await reconnectRelay(rt, "iPhone")).toEqual({ kind: "ok" });
  expect(rt.device.relay).toMatchObject({ on: true, consent: OLDER });
  expect(await pagesGo(rt)).toBe(false);
  await agreeToPages(rt);
  expect(await pagesGo(rt)).toBe(true);
});
