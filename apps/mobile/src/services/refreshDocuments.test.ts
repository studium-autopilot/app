import { expect, it } from "vitest";
import { bundledCatalog } from "@studium-autopilot/core";
import { refreshIliasCalendar, type FeedDeps } from "./feeds";
import { iliasFound } from "./refreshDocuments";

/** A calendar without a stored link, read beside documents that ask ILIAS (`asked`). */
function calendar(asked: boolean) {
  const renewals: string[] = [];
  const ilias = iliasFound(asked);
  const deps = {
    access: { renewFeed: async (feed: string) => (renewals.push(feed), { kind: "unchanged" }) },
    credentials: { feedUrl: async () => null, setFeedUrl: async () => undefined },
    ilias,
  } as unknown as FeedDeps;
  const read = refreshIliasCalendar(deps, "2027-03-31", bundledCatalog(), new Map(), []);
  return { ilias, read, renewals, settle: () => new Promise((resolve) => setTimeout(resolve, 0)) };
}

it("asks for no calendar link once the documents beside it found ILIAS closed: one wait, not two", async () => {
  const { ilias, read, renewals, settle } = calendar(true);
  await settle();
  expect(renewals).toEqual([]);
  ilias.tell("vpn-required");
  expect(await read).toEqual({ kind: "problem", problem: "vpn-required" });
  expect(renewals).toEqual([]);
});

it("asks for it once ILIAS answered the documents, and at once where they aren't asked", async () => {
  const beside = calendar(true);
  beside.ilias.tell(null);
  await beside.read;
  const alone = calendar(false);
  await alone.read;
  expect([beside.renewals, alone.renewals]).toEqual([["ilias-calendar"], ["ilias-calendar"]]);
});
