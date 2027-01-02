import { describe, expect, it } from "vitest";
import { bundledCatalog, type Timetable } from "@studium-autopilot/core";
import { UniError, createSession, type FeedId, type RenewResult, type Transport } from "@studium-autopilot/uni";
import { refreshAlmaTimetable, refreshIliasCalendar, type FeedDeps } from "./feeds";

const ALMA =
  "https://alma.uni-tuebingen.de/alma/pages/cm/exa/timetable/individualTimetableCalendarExport.faces?user=u&hash=";
const ILIAS = "https://ovidius.uni-tuebingen.de/calendar.php?client_id=pr02&token=";
const UNTIL = "2027-03-31";

const calendar = (...events: string[][]) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    ...events.flatMap((lines) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"]),
    "END:VCALENDAR",
    "",
  ].join("\r\n");
const vevent = (uid: string, summary: string, day: string, extra: readonly string[] = []) => [
  `UID:${uid}`,
  `SUMMARY:${summary}`,
  ...extra,
  `DTSTART;TZID=Europe/Berlin:${day}T100000`,
  `DTEND;TZID=Europe/Berlin:${day}T120000`,
];
/** Alma's answer to a dead link: a complete calendar without events (measured 09.11.2026). */
const EMPTY = calendar();
const LECTURE = calendar(
  vevent("1", "Mathematische Methoden der Wirtschaftswissenschaft", "20261109", [
    "CATEGORIES:Vorlesung",
    "RRULE:FREQ=WEEKLY;COUNT=2",
  ]),
);
const STORED: Timetable = {
  series: [],
  sessions: [
    { seriesId: "alma:x", date: "2026-11-02", startMinute: 600, endMinute: 720, online: false, status: "normal" },
  ],
};

/** Feeds behind a fake transport (url → status and body), a stored link, and a renewal that answers `renewal`. */
function setup(
  replies: Record<string, { status: number; body: string }>,
  stored: Partial<Record<FeedId, string>>,
  renewal: RenewResult | UniError = { kind: "unchanged" },
) {
  const fetched: string[] = [];
  const renewals: string[] = [];
  const links = new Map<FeedId, string | null>(Object.entries(stored) as [FeedId, string][]);
  const transport: Transport = {
    text: async (request) => {
      fetched.push(request.url);
      const reply = replies[request.url] ?? { status: 404, body: "" };
      return { status: reply.status, url: request.url, headers: {}, body: reply.body };
    },
    download: async () => {
      throw new Error("no downloads");
    },
    clearCookies: async () => undefined,
  };
  const session = (service: "ilias" | "alma") =>
    createSession({ service, transport, throttle: { acquire: async () => () => undefined }, userAgent: "test" });
  const deps: FeedDeps = {
    access: {
      iliasSession: session("ilias"),
      almaSession: session("alma"),
      renewFeed: async (_, currentUrl) => {
        renewals.push(currentUrl);
        if (renewal instanceof UniError) throw renewal;
        return renewal;
      },
    },
    credentials: {
      feedUrl: async (feed) => links.get(feed) ?? null,
      setFeedUrl: async (feed, url) => {
        links.set(feed, url);
      },
    },
  };
  return { deps, fetched, renewals, links };
}

describe("a feed outside the university network", () => {
  it("reports vpn-required when the renewal's login can't reach ILIAS or Alma, instead of failing the refresh", async () => {
    // No link stored yet, so the refresh asks the login for one, and that request never got an answer while the website did.
    const ilias = setup({}, {}, new UniError("vpn-required", { host: "ovidius.uni-tuebingen.de" }));
    expect(await refreshIliasCalendar(ilias.deps, UNTIL, bundledCatalog(), new Map(), [])).toEqual({
      kind: "problem",
      problem: "vpn-required",
    });
    const alma = setup({}, {}, new UniError("timeout", { host: "alma.uni-tuebingen.de" }));
    expect(await refreshAlmaTimetable(alma.deps, UNTIL, bundledCatalog(), STORED)).toEqual({
      kind: "problem",
      problem: "offline",
    });
  });
});

describe("Alma timetable feed", () => {
  it("checks the link before an empty feed replaces a stored timetable, and reads the renewed one", async () => {
    const { deps, renewals, links } = setup(
      { [`${ALMA}old`]: { status: 200, body: EMPTY }, [`${ALMA}new`]: { status: 200, body: LECTURE } },
      { "alma-timetable": `${ALMA}old` },
      { kind: "renewed", url: `${ALMA}new` },
    );
    const result = await refreshAlmaTimetable(deps, UNTIL, bundledCatalog(), STORED);
    expect(result.kind === "ok" ? result.value.timetable.sessions.map((s) => s.date) : result).toEqual([
      "2026-11-09",
      "2026-11-16",
    ]);
    expect(renewals).toEqual([`${ALMA}old`]);
    expect(links.get("alma-timetable")).toBe(`${ALMA}new`);
  });

  it("accepts the empty feed when Alma still hands out the same link", async () => {
    const { deps } = setup(
      { [`${ALMA}old`]: { status: 200, body: EMPTY } },
      { "alma-timetable": `${ALMA}old` },
      { kind: "unchanged" },
    );
    expect(await refreshAlmaTimetable(deps, UNTIL, bundledCatalog(), STORED)).toEqual({
      kind: "ok",
      value: { timetable: { series: [], sessions: [] }, log: { sessions: 0, allDaySkipped: 0, warnings: 0 } },
    });
  });

  it("keeps the stored timetable when the link was already checked today", async () => {
    const { deps } = setup(
      { [`${ALMA}old`]: { status: 200, body: EMPTY } },
      { "alma-timetable": `${ALMA}old` },
      { kind: "skipped", nextAttemptAt: 0 },
    );
    expect(await refreshAlmaTimetable(deps, UNTIL, bundledCatalog(), STORED)).toEqual({ kind: "none" });
  });

  it("takes an empty feed without a login when nothing was stored", async () => {
    const { deps, renewals } = setup(
      { [`${ALMA}old`]: { status: 200, body: EMPTY } },
      { "alma-timetable": `${ALMA}old` },
    );
    expect(await refreshAlmaTimetable(deps, UNTIL, bundledCatalog(), { series: [], sessions: [] })).toMatchObject({
      kind: "ok",
    });
    expect(renewals).toEqual([]);
  });

  it("never renews on Alma's 403 brake or server trouble", async () => {
    for (const status of [403, 429, 503]) {
      const { deps, renewals } = setup({ [`${ALMA}old`]: { status, body: "" } }, { "alma-timetable": `${ALMA}old` });
      expect((await refreshAlmaTimetable(deps, UNTIL, bundledCatalog(), STORED)).kind).toBe("problem");
      expect(renewals).toEqual([]);
    }
  });

  it("gives a course title without a code the catalog's module", async () => {
    const { deps } = setup({ [`${ALMA}old`]: { status: 200, body: LECTURE } }, { "alma-timetable": `${ALMA}old` });
    const result = await refreshAlmaTimetable(deps, UNTIL, bundledCatalog(), STORED);
    expect(result.kind === "ok" ? result.value.timetable.series.map((s) => [s.moduleCode, s.kind]) : result).toEqual([
      ["S100", "lecture"],
    ]);
  });

  it("goes by law's stricter titles alone: an Examinatorium im Familienrecht is no lecture on it", async () => {
    const feed = calendar(
      vevent("1", "Examinatorium im Familienrecht", "20261109"),
      vevent("2", "Erbrecht", "20261110"),
    );
    const { deps } = setup({ [`${ALMA}old`]: { status: 200, body: feed } }, { "alma-timetable": `${ALMA}old` });
    const result = await refreshAlmaTimetable(deps, UNTIL, bundledCatalog("stex-rechtswissenschaft-po2019"), STORED);
    const series = result.kind === "ok" ? result.value.timetable.series : [];
    expect(series.map((s) => s.moduleCode ?? null)).toEqual([null, "V ErbR"]);
  });

  it("leaves a course title without a code unlinked where its best title match names two modules", async () => {
    // EcoBA's S311 and S312 share their title; an invented catalog gives two modules one German and one English title.
    const ecoba = bundledCatalog();
    const shared = ecoba.modules.filter((m) => m.code === "S311" || m.code === "S312");
    expect(shared.map((m) => m.title)).toEqual([shared[0]?.title, shared[0]?.title]);
    const twins = {
      ...ecoba,
      modules: [
        ...ecoba.modules,
        {
          ...ecoba.modules[0],
          code: "X901",
          title: "Parametrisierte Algorithmen",
          titleEn: "Parameterized Algorithms",
        },
        {
          ...ecoba.modules[0],
          code: "X902",
          title: "Parametrisierte Algorithmen",
          titleEn: "Parameterized Algorithms (Seminar)",
        },
      ],
    } as typeof ecoba;
    const feed = calendar(
      vevent("1", shared[0]?.title ?? "", "20261109"),
      vevent("2", "Parametrisierte Algorithmen", "20261110"),
      vevent("3", "Parameterized Algorithms (Seminar)", "20261111"),
      vevent("4", "S312 Topics", "20261112"),
    );
    const { deps } = setup({ [`${ALMA}old`]: { status: 200, body: feed } }, { "alma-timetable": `${ALMA}old` });
    const result = await refreshAlmaTimetable(deps, UNTIL, twins, STORED);
    expect(
      result.kind === "ok" ? result.value.timetable.series.map((s) => [s.title, s.moduleCode ?? null]) : result,
    ).toEqual([
      [shared[0]?.title, null],
      ["Parametrisierte Algorithmen", null],
      // The longest match names one module; an explicit code is checked first, as before.
      ["Parameterized Algorithms (Seminar)", "X902"],
      ["S312 Topics", "S312"],
    ]);
  });

  it("finds a module by its name alone, without the former name the department's list adds to it", async () => {
    const body = calendar(
      vevent("2", "Deep Learning", "20261109", ["CATEGORIES:Vorlesung", "RRULE:FREQ=WEEKLY;COUNT=2"]),
    );
    const { deps } = setup({ [`${ALMA}old`]: { status: 200, body } }, { "alma-timetable": `${ALMA}old` });
    const result = await refreshAlmaTimetable(deps, UNTIL, bundledCatalog("msc-machine-learning-po2021"), STORED);
    expect(result.kind === "ok" ? result.value.timetable.series.map((s) => s.moduleCode) : result).toEqual(["ML-4103"]);
  });

  it("matches module titles only on whole words and before a room number in WiWi's code form", async () => {
    const base = bundledCatalog("bsc-chemie-po2025");
    const custom = {
      ...base,
      modules: [
        ...base.modules,
        { ...base.modules[0]!, code: "TST-STAT", title: "Statistik", titleEn: "Statistics" },
        { ...base.modules[0]!, code: "TST-INFO", title: "Informatik", titleEn: "Computer Science" },
      ],
    };
    const feed = calendar(
      vevent("1", "Wirtschaftsstatistik", "20261109"),
      vevent("2", "Bioinformatik", "20261110"),
      vevent("3", "Grundpraktikum der Anorganischen Chemie (Raum H101)", "20261111"),
    );
    const { deps } = setup({ [`${ALMA}old`]: { status: 200, body: feed } }, { "alma-timetable": `${ALMA}old` });
    const result = await refreshAlmaTimetable(deps, UNTIL, custom, STORED);
    expect(
      result.kind === "ok" ? result.value.timetable.series.map((s) => [s.title, s.moduleCode ?? null]) : result,
    ).toEqual([
      ["Wirtschaftsstatistik", null],
      ["Bioinformatik", null],
      ["Grundpraktikum der Anorganischen Chemie (Raum H101)", "AC2"],
    ]);
  });
});

describe("ILIAS calendar feed", () => {
  it("renews a dead token, which ILIAS answers with an empty page", async () => {
    const { deps, renewals, fetched } = setup(
      { [`${ILIAS}old`]: { status: 200, body: "" }, [`${ILIAS}new`]: { status: 200, body: calendar() } },
      { "ilias-calendar": `${ILIAS}old` },
      { kind: "renewed", url: `${ILIAS}new` },
    );
    expect(await refreshIliasCalendar(deps, UNTIL, bundledCatalog(), new Map(), [])).toEqual({
      kind: "ok",
      value: { events: [], complete: true, log: { deadlines: 0, unknownKind: 0, dates: 0, warnings: 0 } },
    });
    expect(renewals).toEqual([`${ILIAS}old`]);
    expect(fetched).toEqual([`${ILIAS}old`, `${ILIAS}new`]);
  });

  it("reports a link that stays dead after the day's renewal", async () => {
    const { deps } = setup(
      { [`${ILIAS}old`]: { status: 200, body: "" } },
      { "ilias-calendar": `${ILIAS}old` },
      { kind: "skipped", nextAttemptAt: 0 },
    );
    expect(await refreshIliasCalendar(deps, UNTIL, bundledCatalog(), new Map(), [])).toEqual({
      kind: "problem",
      problem: "ilias-changed",
    });
  });

  it("says what the feed held for the refresh log, an unknown kind and the other dates included", async () => {
    const entry = (uid: string, summary: string, url: string) => [
      `UID:${uid}`,
      `SUMMARY:${summary}`,
      "DTSTART;TZID=Europe/Berlin:20261112T120000",
      "DTEND;TZID=Europe/Berlin:20261112T120000",
      `URL;VALUE=URI:https://ovidius.uni-tuebingen.de/goto.php/${url}`,
    ];
    const feed = calendar(
      entry("1", "Blatt 1 (Abgabetermin)", "exc/9001"),
      entry("2", "Blatt 2 (Abgabe bis)", "exc/9002"),
      entry("3", "Vorlesung 1", "sess/7101"),
    );
    const { deps } = setup({ [`${ILIAS}t`]: { status: 200, body: feed } }, { "ilias-calendar": `${ILIAS}t` });
    const result = await refreshIliasCalendar(deps, UNTIL, bundledCatalog(), new Map(), []);
    expect(result.kind === "ok" ? result.value.log : result).toEqual({
      deadlines: 2,
      unknownKind: 1,
      dates: 1,
      warnings: 0,
    });
  });

  it("gives a deadline the module of its exercise's course, else a code in its title", async () => {
    const deadline = (ref: string, title: string) => [
      `UID:${ref}`,
      `SUMMARY:${title} (Abgabetermin)`,
      "DTSTART;TZID=Europe/Berlin:20261112T235500",
      "DTEND;TZID=Europe/Berlin:20261112T235500",
      `URL;VALUE=URI:https://ovidius.uni-tuebingen.de/goto.php/exc/${ref}`,
    ];
    const feed = calendar(
      deadline("9001", "Übungsblatt 4"),
      deadline("9002", "S100 Blatt 2"),
      deadline("9003", "Blatt 1"),
    );
    const { deps } = setup({ [`${ILIAS}t`]: { status: 200, body: feed } }, { "ilias-calendar": `${ILIAS}t` });
    const result = await refreshIliasCalendar(deps, UNTIL, bundledCatalog(), new Map([["9001", "B110"]]), []);
    expect(result.kind === "ok" ? result.value.events.map((e) => [e.title, e.moduleCode]) : result).toEqual([
      ["Übungsblatt 4", "B110"],
      ["S100 Blatt 2", "S100"],
      ["Blatt 1", undefined],
    ]);
  });
});
