import { describe, expect, it } from "vitest";
import { fakeSession, type FakeReply } from "../http/fakeTransport";
import { fetchFeed, renewFeedLink, type FeedId, type FeedRead } from "./feeds";

const HOUR = 3_600_000;
const OLD = "https://alma.uni-tuebingen.de/alma/pages/cm/exa/timetable/individualTimetableCalendarExport.faces?user=a&hash=old";
const NEW = "https://alma.uni-tuebingen.de/alma/pages/cm/exa/timetable/individualTimetableCalendarExport.faces?user=a&hash=new";

function setup(answer: () => FeedRead) {
  const clock = { t: 10 * 24 * HOUR, now: () => clock.t };
  const last = new Map<FeedId, number>();
  const calls = { n: 0 };
  const deps = {
    clock,
    store: { lastRenewal: async (feed: FeedId) => last.get(feed) ?? null, setLastRenewal: async (feed: FeedId, at: number) => { last.set(feed, at); } },
    discover: async () => {
      calls.n++;
      return answer();
    },
  };
  return { deps, clock, calls };
}
const ok = (url: string): FeedRead => ({ kind: "ok", value: url, signature: "-" });

describe("renewFeedLink", () => {
  it("renews at most once a day per feed and reports only a different link as renewed", async () => {
    const { deps, clock, calls } = setup(() => ok(NEW));
    expect(await renewFeedLink("alma-timetable", OLD, deps)).toEqual({ kind: "renewed", url: NEW });
    clock.t += 23 * HOUR;
    expect(await renewFeedLink("alma-timetable", OLD, deps)).toEqual({ kind: "skipped", nextAttemptAt: clock.t + HOUR });
    expect((await renewFeedLink("ilias-calendar", "", deps)).kind).toBe("renewed");
    clock.t += HOUR;
    expect(await renewFeedLink("alma-timetable", NEW, deps)).toEqual({ kind: "unchanged" });
    expect(calls.n).toBe(3);
  });

  it("counts a failed renewal as the day's attempt", async () => {
    const { deps, calls } = setup(() => ({ kind: "unknown", signature: "kind=unknown" }));
    expect(await renewFeedLink("alma-timetable", OLD, deps)).toEqual({ kind: "failed", read: { kind: "unknown", signature: "kind=unknown" } });
    expect((await renewFeedLink("alma-timetable", OLD, deps)).kind).toBe("skipped");
    expect(calls.n).toBe(1);
  });
});

describe("fetchFeed", () => {
  const answer = (service: "ilias" | "alma", reply: FakeReply) =>
    fetchFeed(fakeSession(() => reply, service).session, service === "alma" ? OLD : "https://ovidius.uni-tuebingen.de/calendar.php?client_id=pr02&token=t");

  it("returns the text, a 4xx as a dead link, and server trouble as unavailable", async () => {
    expect(await answer("ilias", { status: 200, body: "BEGIN:VCALENDAR" })).toEqual({ kind: "text", text: "BEGIN:VCALENDAR" });
    expect(await answer("ilias", { status: 404, body: "" })).toEqual({ kind: "dead", status: 404 });
    expect(await answer("ilias", { status: 403, body: "" })).toEqual({ kind: "dead", status: 403 });
    expect(await answer("ilias", { status: 503, body: "", headers: { "retry-after": "120" } })).toEqual({ kind: "unavailable", status: 503, retryAfterSeconds: 120 });
    expect(await answer("ilias", { status: 429, body: "" })).toMatchObject({ kind: "unavailable", status: 429 });
  });

  it("treats Alma's 403 as its brake, never as a dead link", async () => {
    expect(await answer("alma", { status: 403, body: "" })).toMatchObject({ kind: "unavailable", status: 403 });
  });
});
