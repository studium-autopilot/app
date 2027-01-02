import { expect, it } from "vitest";
import { bundledCatalog } from "@studium-autopilot/core";
import type { SyncReport } from "@studium-autopilot/uni";
import { refreshIliasCalendar, type FeedDeps } from "./feeds";
import { coursesRead, iliasFound, NO_DOCUMENTS } from "./refreshDocuments";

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

it("has read the courses only when no page of theirs is left for later, files aside", () => {
  const report = (containers: number, downloads: number, listed = 5) =>
    ({ stop: { reason: "budget" }, listed, pending: { containers, downloads } }) as SyncReport;
  expect(coursesRead({ ...NO_DOCUMENTS, report: report(3, 0) })).toBe(false);
  expect(coursesRead({ ...NO_DOCUMENTS, report: report(0, 12) })).toBe(true);
  expect(coursesRead({ ...NO_DOCUMENTS, report: report(0, 0), problem: "offline" })).toBe(false);
  // The time ran out before the memberships page: an empty tree has nothing left either.
  expect(coursesRead({ ...NO_DOCUMENTS, report: report(0, 0, 0) })).toBe(false);
  expect(coursesRead(NO_DOCUMENTS)).toBe(false);
});
