import { describe, expect, it } from "vitest";
import { DEFAULT_PROGRAMME, matchRecordedDegree } from "@studium-autopilot/core";
import { almaPasswordLogin } from "@studium-autopilot/uni";
import { MONDAY, crawl, demoSetup } from "./testing";
import { createDemoTransport } from "./transport";

describe("demo transport smoke", () => {
  it("logs in with demo and rejects any other user name", async () => {
    const setup = demoSetup();
    expect(await setup.verify()).toEqual({ kind: "done", outcome: { kind: "ok", passwordSent: true } });
    expect(await demoSetup(MONDAY, "zxabc01").verify()).toEqual({ kind: "done", outcome: { kind: "rejected" } });
    const transport = createDemoTransport({ clock: MONDAY });
    await expect(
      transport.text({
        url: "https://example.org/",
        method: "GET",
        headers: {},
        body: null,
        redirect: "follow",
        timeoutMs: 1,
        maxBytes: 1e6,
        signal: null,
      }),
    ).rejects.toMatchObject({ kind: "network" });
  });

  it("crawls every demo ILIAS container and downloads valid PDF/ZIP bytes", async () => {
    const setup = demoSetup();
    const { memberships, containers, files } = await crawl(setup);
    expect(memberships.courses.length).toBeGreaterThan(0);
    expect(containers.filter((c) => c.kind !== "ok")).toEqual([]);
    const sample = files[0]!.item;
    const result = await setup.client.download(sample, { destination: "tmp/0", maxBytes: 5_000_000 });
    expect(result).toMatchObject({ kind: "ok" });
    const magic = String.fromCharCode(...(setup.transport.files.get("tmp/0") ?? new Uint8Array()).subarray(0, 4));
    expect(magic).toBe(sample.extension === "pdf" ? "%PDF" : "PK\u0003\u0004");
  });

  it("reads the ILIAS calendar feed and Alma timetable/enrollments, and rejects wrong Alma user", async () => {
    const setup = demoSetup();
    const iliasUrl = await setup.client.calendarFeedUrl();
    expect(iliasUrl.kind).toBe("ok");
    const almaUrl = await setup.alma.timetableFeedUrl();
    expect(almaUrl).toMatchObject({
      kind: "ok",
      value: expect.stringContaining("individualTimetableCalendarExport.faces?user="),
    });
    expect((await setup.alma.enrollments()).kind).toBe("ok");
    const degrees = await setup.alma.degrees();
    expect(degrees.kind === "ok" && degrees.value.map(matchRecordedDegree)).toMatchObject([
      { prefill: { programme: DEFAULT_PROGRAMME }, semester: 3 },
    ]);
    const login = almaPasswordLogin({ username: "someone", readPassword: async () => "x" });
    expect(await login.logIn(setup.almaSession, null)).toEqual({ kind: "rejected" });
  });
});
