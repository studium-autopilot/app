/**
 * The Staatsexamen Medizin and Zahnmedizin on screen (invented students): each state exam with its proofs and next step, Zahnmedizin
 * without a Gesamtnote, and where the timetable is, since the app can't have it.
 */
import {
  berlinToUtc,
  bundledCatalog,
  examOverview,
  formsGesamtnote,
  mayHaveExamDate,
  overallGrade,
  profileInCatalog,
  stateExamApplications,
  stateExamEvents,
  type Exam,
  publishedCalendar,
  studyProgress,
  widgetSnapshot,
  type ModuleState,
  type StudyData,
} from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";
import { deadlinesLine, markLabel, markValue, milestoneLabel } from "../../ui/text";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { emptyWeekText } from "../../../widgets/today";
import { createStudyView, type StudyInput } from "../../services/studyView";
import { elsewhereText, planElsewhere } from "../model/planElsewhere";
import { chipLabel } from "../dates/calendarModel";
import { applicationAction, applyDay, withStateDates } from "../dates/ExamRow";
import { examLabel } from "../model/moduleNames";
import { comesNext } from "../onboarding/ArrivalCover";
import { weeksText } from "../model/events";
import { nextExamLabel, oralWeeksFirst } from "../today/examTile";
import { standingTile } from "../today/gradeTile";
import { Txt } from "../../ui";
import { GradeCard } from "./GradeCard";
import { journeyView, type MilestoneName } from "./journeyModel";
import { journeySteps } from "./journeySteps";
import { stateExamLine, StateExams } from "./StateExams";
import { modelPlanGrid, planColumns } from "./semesterPlan";
import { attemptChoices, moduleItems } from "./studyModel";
import { studyRuleGroups } from "./studyRules";
import { StudySummary } from "./StudySummary";

const medicine = bundledCatalog("stex-humanmedizin-po2016");
const dentistry = bundledCatalog("stex-zahnmedizin-po2022");
const TODAY = "2027-01-02";
const passed = (...codes: string[]): ModuleState[] => codes.map((code) => ({ code, status: "passed" }));

function screens(catalog: typeof medicine, studyStart: string, modules: readonly ModuleState[] = [], today = TODAY) {
  const profile = profileInCatalog(catalog, { programme: catalog.id, studyStart, track: "open", leaveSemesters: [] });
  const study = { catalog, modules, courses: [], calendar: publishedCalendar(), profile } as unknown as StudyData;
  const progress = studyProgress(study, today);
  const name: MilestoneName = (kind, _part, index) => milestoneLabel(catalog, profile.track, kind, index);
  const view = journeyView(study, progress, today, name);
  const size = { width: 393, fontScale: 1 };
  return {
    study,
    progress,
    view,
    steps: journeySteps(view, today),
    lines: progress.stateExams.map((_, index) => stateExamLine(study, progress.stateExams, index, today)),
    rules: studyRuleGroups(study, progress, name),
    exams: renderUi(
      <StateExams
        study={study}
        exams={progress.stateExams}
        items={moduleItems(study, progress.timeline)}
        today={today}
        onOpen={() => undefined}
      />,
      size,
    ).text(),
    summary: renderUi(
      <StudySummary study={study} progress={progress} plannedEcts={9} forecast={view.forecast} />,
      size,
    ).text(),
    grades: renderUi(<GradeCard study={study} />, size).text(),
  };
}

describe("state exams on Studium", () => {
  it("say how many proofs are ticked, the next application day and who decides", () => {
    const { exams } = screens(medicine, "SS 2025", passed("HM-01", "HM-02", "HM-EH"));
    expect(exams).toContain("M13 / 18 Nachweise");
    expect(exams).toContain("Antrag bis 10.01.2027");
    expect(exams).toContain("App-Zählung. Über die Zulassung entscheidet das Landesprüfungsamt.");
  });

  it("follow the exam from the application to its grade", () => {
    const first = (status: ModuleState["status"], grade?: number, today = TODAY) =>
      screens(medicine, "SS 2025", [{ code: "HM-M1", status, ...(grade ? { grade } : {}) }], today).lines[0];
    expect(first("registered")).toMatchObject({ next: "angemeldet" });
    expect(first("planned")).toMatchObject({ next: "Antrag bis 10.01.2027" });
    expect(first("failed")?.next).toContain("lädt dich das Landesprüfungsamt");
    const last = screens(medicine, "SS 2025", [{ code: "HM-M1", status: "failed", attempt: 3 }]).lines[0];
    expect(last?.next).toBe("nicht bestanden: Wie es weitergeht, sagt dir das Landesprüfungsamt");
    expect(first("passed", 2.5)).toMatchObject({ next: "bestanden · 2,5", tone: "good" });
    expect(first("open", undefined, "2027-01-11")).toMatchObject({
      next: "Antragsfrist war der 10.01.2027",
      tone: "warn",
    });
  });

  it("name the Studienordnung's last semester in Zahnmedizin until it is met", () => {
    const { lines } = screens(dentistry, "WS 2026/27");
    expect(lines.map((line) => line?.latest)).toEqual([
      "nach der Studienordnung spätestens 30.09.2030",
      "nach der Studienordnung spätestens 30.09.2032",
      "Antrag nach der Studienordnung spätestens 30.09.2036",
    ]);
    expect(screens(dentistry, "WS 2026/27", passed("ZM-Z1")).lines[0]?.latest).toBeUndefined();
  });

  it("never say ECTS or promise an admission", () => {
    for (const catalog of [medicine, dentistry]) {
      const { study: _study, progress: _progress, ...said } = screens(catalog, "WS 2024/25", passed("HM-01", "ZM-01"));
      const text = JSON.stringify(said, (key, value: unknown) => (key === "ects" ? undefined : value));
      expect(text).not.toMatch(/ECTS|bist (du )?zugelassen/i);
      // The ordinance's own rule may say what ends the right to be examined; the app never says it of the student.
      expect(text.replace(JSON.stringify(said.rules), "")).not.toMatch(/Prüfungsanspruch|erlischt|verloren/i);
    }
  });
});

describe("the study path", () => {
  it("has a diamond of its own for each of the three applications", () => {
    const { view, steps } = screens(medicine, "WS 2026/27");
    const labels = view.milestones.filter((m) => m.kind === "stateExamApplication").map((m) => [m.label, m.detail]);
    expect(labels).toEqual([
      ["Antrag M1", "bis 10.06.2028"],
      ["Antrag M2", "bis 10.06.2031"],
      ["Antrag M3", "bis 10.06.2032"],
    ]);
    expect(new Set(steps.map((step) => step.key)).size).toBe(steps.length);
  });

  it("has Zahnmedizin's first proof and the last semester of each exam", () => {
    const { view } = screens(dentistry, "WS 2026/27");
    const at = (label: string) => view.milestones.find((m) => m.label === label)?.detail;
    expect(at("Erster Leistungsnachweis")).toBe("bis 30.09.2027 · 0 / 1 Leistung");
    expect(at("Frist Z1")).toBe("spätestens 30.09.2030");
  });
});

describe("Zahnmedizin has no Gesamtnote", () => {
  const graded: ModuleState[] = [
    { code: "ZM-Z1", status: "passed", grade: 1.3 },
    { code: "ZM-Z2", status: "passed", grade: 1.83 },
  ];

  it("in the summary, the grades card, the Zielnote or the rules", () => {
    const { summary, grades, rules } = screens(dentistry, "WS 2022/23", graded);
    expect(summary).not.toContain("Gesamtnote");
    expect(grades).toBe("");
    expect(formsGesamtnote(dentistry)).toBe(false);
    expect(formsGesamtnote(medicine)).toBe(true);
    expect(rules.find((group) => group.title === "Gesamtnote")?.lines[0]?.text).not.toContain("Nachkommastelle");
  });

  it("and Heute shows the next state exam in its place", () => {
    const tile = (catalog: typeof medicine, modules: ModuleState[]) => {
      const { study } = screens(catalog, "WS 2022/23", modules);
      return standingTile(study, overallGrade(catalog, modules, study.profile.track, []), null, TODAY);
    };
    expect(tile(dentistry, graded)).toMatchObject({ label: "Nachweise Z3", value: "1 / 32", sub: "App-Zählung" });
    expect(tile(medicine, [])).toMatchObject({ label: "Nachweise M1", value: "0 / 18", sub: "App-Zählung" });
    // After the M1 there is no Gesamtnote either, before the M3.
    const first: ModuleState = { code: "HM-M1", status: "passed", grade: 2.5 };
    expect(tile(medicine, [first])).toMatchObject({ label: "Nachweise M2" });
    const two = screens(medicine, "WS 2022/23", [first, { code: "HM-M2", status: "passed", grade: 2 }]);
    expect(two.summary).toContain("noch keine GesamtnoteM1 2,5 · M2 2,0");
    expect(two.grades).toContain("M1 2,5 · M2 2,0");
    expect(two.summary + two.grades).not.toMatch(/2,25/);
    const all = (["HM-M1", "HM-M2", "HM-M3"] as const).map((code) => ({ ...first, code }));
    expect(tile(medicine, all)).toMatchObject({ label: "Gesamtnote", value: "2,50" });
  });

  it("and the Z2's two decimals stay as they are", () => {
    expect([markLabel(1.83, dentistry.grades), markValue(1.83, dentistry.grades)]).toEqual(["Note 1,83", "1,83"]);
    expect(markValue(1.3, dentistry.grades)).toBe("1,3");
  });
});

describe("what the app can't know", () => {
  it("is said with the portal that holds it, for these two programmes only", () => {
    expect(elsewhereText(planElsewhere(medicine), "week")).toContain(
      "Dein Stundenplan steht in Moses-Med, nicht in dieser App",
    );
    expect(elsewhereText(planElsewhere(medicine), "day")).toContain("Moses-Med und SIMED");
    expect(elsewhereText(planElsewhere(dentistry), "exams")).toContain("ZAMED");
    for (const id of ["stex-rechtswissenschaft-po2019", "ecoba-po2023"])
      expect(planElsewhere(bundledCatalog(id)), id).toEqual({});
  });
});

describe("what runs over several semesters", () => {
  it("says until when, and a semester without a finished one isn't empty", () => {
    const { study, progress } = screens(medicine, "WS 2024/25");
    const at = (n: number) => progress.semesters.findIndex((semester) => semester.entry.studySemester === n);
    const columns = planColumns(study, progress, () => "");
    expect(columns[at(5)]?.meta).toBe("11 laufend");
    expect(columns[at(5)]?.cells.map((cell) => cell.value)).toContain("bis 9. FS");
    expect(columns[at(9)]?.meta).toBe("15 Leistungen");
    const plan = modelPlanGrid(study, "winter", progress.timeline);
    expect(JSON.stringify(plan)).toContain("bis 9. FS");
    expect(plan[4]?.meta).toBe("11 laufend");
  });
});

describe("a state exam's days", () => {
  it("go by their own titles, and its oral weeks come first when they begin first", () => {
    const { study } = screens(dentistry, "WS 2022/23", passed("ZM-Z1"), "2027-01-04");
    const withDates = { ...study, events: stateExamEvents(study, "2027-01-04"), eventStates: [] } as StudyData;
    const written = withDates.events.find((event) => event.title === "Z3 schriftlich");
    const exam = written && ({ event: written, moduleCode: "ZM-Z3", date: written.start } as Exam);
    expect(exam && examLabel(dentistry, exam)).toBe("Z3 schriftlich");
    expect(written && chipLabel(written)).toBe("Z3 schriftlich");
    const weeks = oralWeeksFirst(withDates, exam, "2027-01-04");
    expect(weeks?.title).toBe("Z2 mündlich-praktisch (Zeitraum, vorläufig)");
    expect(nextExamLabel(weeks)).toBe("Nächste Staatsprüfung");
    expect(weeks && weeksText(weeks, "2027-01-04")).toBe("bis Do 25.03. · in 49 Tagen");
    expect(weeks && weeksText(weeks, "2027-03-01")).toBe("läuft · bis Do 25.03.");
  });
});

it("the widgets name the portal on a teaching day instead of calling it free", () => {
  const { study } = screens(medicine, "WS 2024/25");
  const data = { ...study, events: [], eventStates: [] } as StudyData;
  const clock = { now: () => berlinToUtc("2027-01-12", 600) };
  const empty = (name?: string) =>
    emptyWeekText(
      widgetSnapshot(data, { series: [], sessions: [] }, clock, name).weeks[0]?.empty ?? null,
      "2027-01-12",
    );
  expect(empty(planElsewhere(medicine).timetable?.name)).toBe("Stundenplan: Moses-Med");
  expect(empty()).toBe("Keine Lehrveranstaltungen");
});

it("only what the faculty examines is looked up in its portal", () => {
  const examined = medicine.modules.filter((module) => mayHaveExamDate(module.assessment)).map((module) => module.code);
  expect(examined).toEqual(expect.arrayContaining(["HM-01", "HM-11", "HM-30"]));
  const exams = [...medicine.modules, ...dentistry.modules].filter(({ code }) => /-[MZ][123]$/.test(code));
  expect(exams.map(({ assessment }) => mayHaveExamDate(assessment))).toEqual(Array(6).fill(true));
  for (const code of ["HM-10", "HM-EH", "HM-KPD", "HM-FAM", "HM-PJ", "HM-BP1"]) expect(examined).not.toContain(code);
});

describe("attempts", () => {
  it("offer Humanmedizin's once-only fourth, but not in a state exam", () => {
    expect(attemptChoices(medicine, "HM-06", undefined)).toEqual(["1", "2", "3", "4"]);
    expect(attemptChoices(medicine, "HM-M1", undefined)).toEqual(["1", "2", "3"]);
    expect(attemptChoices(dentistry, "ZM-06", undefined)).toEqual(["1", "2", "3"]);
  });
});

it("Heute's line counts Zahnmedizin's first proof", () => {
  expect(deadlinesLine(screens(dentistry, "WS 2026/27").progress.ects)).toBe("1. LN 0 / 1");
  expect(deadlinesLine(screens(dentistry, "WS 2026/27", passed("ZM-06")).progress.ects)).toBe("1. LN erbracht");
});

const NONE = { series: [], sessions: [] };
const input = (programme: string): StudyInput => {
  const catalog = bundledCatalog(programme);
  return {
    catalog,
    calendar: publishedCalendar(),
    profile: profileInCatalog(catalog, { programme, studyStart: "SS 2025", track: "open", leaveSemesters: [] }),
    modules: [],
    central: [],
    offers: [],
    interests: { followedGroups: new Set(), hiddenTopics: new Set(), inDepartment: false },
    ilias: [],
    own: [],
    eventStates: [],
    enrollments: null,
    courses: [],
    memberships: [],
    timetables: { central: NONE, alma: NONE },
    hiddenSeries: new Set(),
    iliasGroups: [],
    groupChoices: new Map(),
    today: "2027-01-02",
  };
};

it("lists the M1's application and days for a student of medicine, and none for another programme", () => {
  const view = createStudyView();
  const given = input("stex-humanmedizin-po2016");
  const study = view.study(given);
  expect(study.events.map((event) => event.title)).toEqual(
    expect.arrayContaining(["Antrag auf Zulassung: M1", "M1 schriftlich, 1. Tag"]),
  );
  expect(view.study(given)).toBe(study);
  expect(createStudyView().study(input("ecoba-po2023")).events).toEqual([]);
});

it("Prüfungen names the M1's application first, then the exam it opens, and no later one's day on that", () => {
  const page = (today: string) => {
    const study = createStudyView().study({ ...input("stex-humanmedizin-po2016"), today });
    const overview = examOverview(study, today);
    const exams = overview.outsidePeriods;
    const open = stateExamApplications(study, today);
    const rows = exams.map((exam) => ({ exam, view: <Txt key={exam.event.id}>{exam.event.title}</Txt> }));
    const views = rows.map(({ view }) => view);
    return {
      first: applicationAction(open, exams[0] ?? null, today),
      text: renderUi(<>{withStateDates(rows, views, study, today)}</>).text(),
      days: exams.map((exam) => applyDay(exam, overview, open)),
    };
  };
  const { first, text, days } = page("2027-01-04");
  expect(first).toEqual({ text: "Antrag auf Zulassung: M1 in 6 Tagen", warn: true });
  expect(text).toMatch(/Antrag auf Zulassung: M1.*in 6 Tagen.*M1 schriftlich, 1. Tag/);
  expect(days).toEqual(["2027-01-10", null]);
  expect(page("2027-01-12")).toMatchObject({ first: null, days: [null, null] });
});

it("ends the first start without promising a timetable the login doesn't bring", () => {
  expect(comesNext(true, true)).toBe("Unterlagen und Postfach kommen gerade von der Uni.");
  expect(comesNext(true, false)).toBe("Unterlagen, Stundenplan und Postfach kommen gerade von der Uni.");
});
