import { expect, it } from "vitest";
import { measureFreshness } from "./testing/freshness";
import { WIFI } from "./testing/universityWorld";

const SECOND = 1_000;

/** Limits on a small semester at the fake university, in virtual time; `node scripts/freshness.mjs` prints a full one's numbers. */
it("keeps the student from waiting: launch, return, tap, a flaky connection and one that comes back", async () => {
  const { out, errors } = await measureFreshness(WIFI, 2);
  expect(errors).toEqual([]);
  // The timetable and the deadlines wait for nothing else, least of all the login of the documents.
  expect(out.coldMorning.timetable).toBeLessThan(1 * SECOND);
  expect(out.coldMorning.deadline).toBeLessThan(1 * SECOND);
  expect(out.coldMorning.courseFileReady).toBeLessThan(10 * SECOND);
  // The documents of a return start with it, not after the feeds.
  expect(out.warmReturn.firstPage).toBeLessThan(0.5 * SECOND);
  // A file uploaded minutes ago into a folder the refreshes read once an hour: there about a second after the folder opens.
  expect(out.openedFolder.shown).toBeLessThan(2 * SECOND);
  expect(out.openedFolder.ready).toBeLessThan(3 * SECOND);
  // Eight recordings of 30 MB are loading; the tapped sheet passes them.
  expect(out.tapDuringSync.outcome).toBe("done");
  expect(out.tapDuringSync.ms).toBeLessThan(3 * SECOND);
  // Every fifth transfer breaks: nothing is left for the next refresh.
  expect(out.lossyReturn.filesOfTen).toBe(10);
  expect(out.offlineReturn.problem).toBe("offline");
  expect(out.backOnline.asked).toBeGreaterThan(0);
}, 120_000);
