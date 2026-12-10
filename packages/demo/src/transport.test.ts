import type { Clock } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { ILIAS_ORIGIN, almaPasswordLogin } from "@studium-autopilot/uni";
import { MONDAY, crawl, demoSetup } from "./testing";
import { createDemoTransport } from "./transport";

describe("demo login", () => {
  it("logs in with the real Shibboleth flow: user name demo, any password", async () => {
    const setup = demoSetup();
    expect(await setup.verify()).toEqual({ kind: "done", outcome: { kind: "ok", passwordSent: true } });
    expect(setup.state().rejectedAt).toBeNull();
  });

  it("rejects any other user name as the IdP does", async () => {
    expect(await demoSetup(MONDAY, "zxabc01").verify()).toEqual({ kind: "done", outcome: { kind: "rejected" } });
  });

  it("logs in lazily from a cold client, and again after logout", async () => {
    const setup = demoSetup();
    expect((await setup.client.memberships()).kind).toBe("ok");
    await setup.client.logOut();
    expect((await setup.client.memberships()).kind).toBe("ok");
  });

  it("answers unknown hosts with a network error", async () => {
    const transport = createDemoTransport({ clock: MONDAY });
    await expect(transport.text({ url: "https://example.org/", method: "GET", headers: {}, body: null, redirect: "follow", timeoutMs: 1, maxBytes: 1e6, signal: null }))
      .rejects.toMatchObject({ kind: "network" });
  });
});

describe("demo ILIAS", () => {
  it("lists ~6 courses with module codes, one without and the student's group", async () => {
    const { memberships } = await crawl(demoSetup());
    expect(memberships.courses.map((c) => c.moduleCode)).toEqual(["B180", "B290", "E210", "E230", "S100", "S220", null]);
    expect(memberships.groups).toMatchObject([{ type: "grp", title: "Tutorium Gruppe 2", moduleCode: null }]);
  });

  it("shows S100's week plan on its course page, through the real reader, with its links", async () => {
    const setup = demoSetup();
    const listing = await setup.client.container({ refId: "5310100", type: "crs" });
    if (listing.kind !== "ok") throw new Error(listing.kind);
    const table = listing.value.page.find((block) => block.kind === "table");
    if (table?.kind !== "table") throw new Error("no week plan");
    expect(table.rows.slice(0, 3)).toEqual([
      [["Woche"], ["Datum"], ["Vorlesung"], ["Übung"], ["Video"]],
      [["1"], ["12.10.2026"], ["Vektoren und Matrizen"], [], ["Aufzeichnung"]],
      [["2"], ["19.10.2026"], ["Lineare Gleichungssysteme"], ["Blatt 1"], ["Aufzeichnung"]],
    ]);
    // The sheet leads to the sheets' folder in ILIAS, the recording to TIMMS; this Monday's lecture has none yet.
    expect(table.links?.[2]).toEqual([[], [], [],
      [{ line: 0, start: 0, end: 7, target: { kind: "ilias", url: `${ILIAS_ORIGIN}/goto.php/fold/5310121`, refId: "5310121" } }],
      [{ line: 0, start: 0, end: 12, target: { kind: "web", url: "https://timms.example.org/tp/s100-2" } }]]);
    expect(table.rows[5]?.slice(1, 2)).toEqual([["09.11.2026"]]);
    expect(table.rows[5]?.[4]).toEqual([]);
  });

  it("reads every container with ok, in the ILIAS tree", async () => {
    const { containers, files } = await crawl(demoSetup());
    expect(containers.filter((c) => c.kind !== "ok")).toEqual([]);
    expect(containers.length).toBeGreaterThan(25);
    const paths = files.map((f) => [...f.path, f.item.title].join(" / "));
    expect(paths).toContain("S100 Mathematische Methoden der Wirtschaftswissenschaft - WS26/27 / Übungsblätter / Lösungen / Lösung Übungsblatt 3");
    expect(paths).toContain("S100 Mathematische Methoden der Wirtschaftswissenschaft - WS26/27 / 2026-11-09, 10:15 - 11:45: Sitzung 5: Ableitungen und Elastizitäten / Folien Sitzung 5"
      .replace("2026-11-09, ", "Heute, "));
    expect(paths).toContain("E230 Macroeconomics II - WS26/27 / Organisatorisches / Course Outline.pdf");
    expect(paths.some((p) => p.startsWith("S100 Mathematische Methoden der Wirtschaftswissenschaft - WS26/27 / Tutorien / Tutorium Gruppe 2 /"))).toBe(true);
    expect(new Set(files.map((f) => f.item.extension))).toEqual(new Set(["pdf", "zip"]));
  });

  it("shows the session of this week with its date and materials", async () => {
    const setup = demoSetup();
    const course = await setup.client.container({ refId: "5310100", type: "crs" });
    if (course.kind !== "ok") throw new Error(course.kind);
    const sessions = course.value.items.filter((item) => item.type === "sess");
    expect(sessions).toHaveLength(6);
    expect(sessions.map((s) => s.session?.date)).toContain("2026-11-09");
    expect(sessions.find((s) => s.session?.date === "2026-11-09")).toMatchObject({ properties: ["Materialien zur Sitzung: 1"], blockTitle: "" });
    expect(course.value.items.find((item) => item.title === "Vorlesungsfolien")?.blockTitle).toBe("Vorlesung");
  });

  it("downloads real PDFs and the non-PDF files", async () => {
    const setup = demoSetup();
    const { files } = await crawl(setup);
    let index = 0;
    for (const { item } of files) {
      const destination = `tmp/${index++}`;
      const result = await setup.client.download(item, { destination, maxBytes: 5_000_000 });
      expect(result, item.title).toMatchObject({ kind: "ok" });
      const bytes = setup.transport.files.get(destination) ?? new Uint8Array();
      expect(result.kind === "ok" && result.bytes).toBe(bytes.length);
      const magic = String.fromCharCode(...bytes.subarray(0, 4));
      expect(magic, item.title).toBe(item.extension === "pdf" ? "%PDF" : "PK\u0003\u0004");
      expect(item.size, item.title).toBeCloseTo(bytes.length, -2);
    }
  });

  it("publishes the second version of the B180 slides on request", async () => {
    const transport = createDemoTransport({ clock: MONDAY, documentRevision: 1 });
    const setup = demoSetup(MONDAY, "demo", transport);
    const slides = async () => {
      const folder = await setup.client.container({ refId: "5310210", type: "fold" });
      if (folder.kind !== "ok") throw new Error(folder.kind);
      return folder.value.items.find((item) => item.refId === "5310213");
    };
    const first = await slides();
    expect(first?.properties).not.toContain("Version: 2");
    transport.publishNewVersions();
    const second = await slides();
    expect([transport.documentRevision, second?.properties.includes("Version: 2"), second?.modified]).toEqual([2, true, { date: "2026-11-08", minute: 1060 }]);
    expect(second?.size).not.toBe(first?.size);
  });

  it("finds the calendar feed, which needs no session", async () => {
    const setup = demoSetup();
    const url = await setup.client.calendarFeedUrl();
    if (url.kind !== "ok") throw new Error(url.kind);
    expect(url.value).toContain("limited=1");
    const feed = await createDemoTransport({ clock: MONDAY }).text({ url: url.value, method: "GET", headers: {}, body: null, redirect: "follow", timeoutMs: 1, maxBytes: 1e6, signal: null });
    expect(feed.headers["content-type"]).toMatch(/^text\/calendar/);
    expect(feed.body).toContain("SUMMARY:Abgabe Übungsblatt 4 (Abgabetermin)");
    expect(feed.body).toContain("DTSTART;TZID=Europe/Berlin:20261111T120000");
  });
});

describe("demo Alma", () => {
  it("finds the timetable feed and logs out", async () => {
    const setup = demoSetup();
    const url = await setup.alma.timetableFeedUrl();
    expect(url).toMatchObject({ kind: "ok", value: expect.stringContaining("individualTimetableCalendarExport.faces?user=") });
    // The run logged out: a fresh request sees the anonymous start page again.
    const start = await setup.almaSession.fetchPage({ url: "https://alma.uni-tuebingen.de/alma/pages/cs/sys/portal/hisinoneStartPage.faces" });
    expect(start.body).toContain("mobileLoginForm");
    const feed = await setup.almaSession.fetchPage({ url: url.kind === "ok" ? url.value : "" });
    expect(feed.body).toContain("BEGIN:VCALENDAR");
    expect(feed.body).toContain("EXDATE;TZID=Europe/Berlin:20261110T080000");
    expect(feed.body).toContain("RECURRENCE-ID;TZID=Europe/Berlin:20261111T100000");
  });

  it("lists nothing on the page Belegungen before the Haupttermin's window opens, then E230 as the real page lists an exam", async () => {
    expect(await demoSetup().alma.enrollments()).toMatchObject({ kind: "ok", value: { kind: "none", semester: "WS 2026/27" } });
    const december: Clock = { now: () => Date.UTC(2026, 11, 10, 9, 0) };
    expect(await demoSetup(december).alma.enrollments()).toEqual({
      kind: "ok",
      value: {
        kind: "entries",
        semester: "WS 2026/27",
        exams: [{ title: "E230-1 Macroeconomics II", moduleCode: "E230", status: "admitted", statusText: "zugelassen", semester: "WS 2026/27", dates: ["2027-02-10"] }],
        others: [],
      },
      signature: expect.any(String),
    });
    const worst = createDemoTransport({ clock: december, variant: { data: "worst", firstName: "Ann" } });
    const read = await demoSetup(december, "demo", worst).alma.enrollments();
    expect(read).toMatchObject({ kind: "ok", value: { exams: [{ moduleCode: "E230" }, { moduleCode: "X901", status: "registered", dates: ["2027-03-02"] }] } });
  });

  it("rejects a wrong user name with Alma's message", async () => {
    const { almaSession } = demoSetup();
    const login = almaPasswordLogin({ username: "someone", readPassword: async () => "x" });
    expect(await login.logIn(almaSession, null)).toEqual({ kind: "rejected" });
  });
});
