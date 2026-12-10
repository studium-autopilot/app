import { describe, expect, it } from "vitest";
import { asOf } from "./asOf";
import { instant } from "./format";
import { demoSnapshotAt, recordOf } from "./testing";

const HOUR = 3_600_000;
/** Friday 13 November 2026, 14:01 in Berlin (13:01 UTC). */
const FRIDAY = Date.UTC(2026, 10, 13, 13, 1);

async function record(overrides: { checkedAt?: number; problem?: "login-rejected" | "vpn-required" | null } = {}) {
  const snapshot = await demoSnapshotAt();
  return recordOf(
    { ...snapshot, status: { lastRefreshAt: FRIDAY, problem: overrides.problem ?? null, uniLogin: "verified" } },
    { uploadedAt: FRIDAY, checkedAt: overrides.checkedAt ?? FRIDAY },
  );
}

describe("as_of", () => {
  it("is quiet while the app checked in within a day and saw no problem", async () => {
    expect(asOf(await record(), FRIDAY + 2 * HOUR)).toEqual({
      uploaded: "2026-11-13T14:01+01:00",
      checked: "2026-11-13T14:01+01:00",
      app_refreshed: "2026-11-13T14:01+01:00",
    });
  });

  it("warns when the app hasn't checked in for over a day, naming when it last did", async () => {
    const result = asOf(await record(), FRIDAY + 30 * HOUR);
    expect(result.warning).toBe(
      "The app last checked in Fri 13 Nov 14:01, over a day ago; newer changes may be missing. Ask the student to open Studium Autopilot.",
    );
  });

  it("warns about a refresh problem with the time the data is from, whatever the heartbeat", async () => {
    const result = asOf(await record({ problem: "login-rejected", checkedAt: FRIDAY + 26 * HOUR }), FRIDAY + 27 * HOUR);
    expect(result.problem).toBe("login-rejected");
    expect(result.warning).toBe(
      "The app's university login was rejected; ILIAS deadlines, documents and the Alma timetable are as of Fri 13 Nov 14:01.",
    );
  });

  // Review 21.11. (E2-4): it said "ILIAS and Alma were closed" when only one had hung; the snapshot doesn't say which.
  it("names neither service as closed for certain after a closed university network", async () => {
    const result = asOf(await record({ problem: "vpn-required" }), FRIDAY + 2 * HOUR);
    expect(result.warning).toBe(
      "ILIAS or Alma didn't answer the app at its last refresh while the university's website did (off campus both need the student's eduVPN); ILIAS deadlines, documents and the Alma timetable are as of Fri 13 Nov 14:01.",
    );
  });

  it("writes Berlin local time with the right offset on both sides of the switches to and from summer time", () => {
    // Autumn: 25 Oct 2026, 03:00 summer time becomes 02:00 winter time; the hour 02:00–02:59 happens twice.
    expect(instant(Date.UTC(2026, 9, 24, 12, 0))).toBe("2026-10-24T14:00+02:00");
    expect(instant(Date.UTC(2026, 9, 25, 0, 30))).toBe("2026-10-25T02:30+02:00");
    expect(instant(Date.UTC(2026, 9, 25, 1, 30))).toBe("2026-10-25T02:30+01:00");
    expect(instant(Date.UTC(2026, 9, 26, 12, 0))).toBe("2026-10-26T13:00+01:00");
    // Spring: 28 Mar 2027, 02:00 winter time becomes 03:00 summer time.
    expect(instant(Date.UTC(2027, 2, 28, 0, 59))).toBe("2027-03-28T01:59+01:00");
    expect(instant(Date.UTC(2027, 2, 28, 1, 0))).toBe("2027-03-28T03:00+02:00");
  });

  it("keeps each instant's own offset when upload and heartbeat lie on either side of a switch", async () => {
    const summer = Date.UTC(2026, 9, 24, 16, 0);
    const winter = Date.UTC(2026, 9, 25, 16, 0);
    const result = asOf({ ...(await record()), uploadedAt: summer, checkedAt: winter }, winter + HOUR);
    expect(result).toMatchObject({ uploaded: "2026-10-24T18:00+02:00", checked: "2026-10-25T17:00+01:00" });
    expect(result.warning).toBeUndefined();
  });
});
