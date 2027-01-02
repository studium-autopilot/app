/** Law's "Examen" rows and pages for an invented student: what shows when, and no day the sources don't give. */
import {
  bundledCatalog,
  profileInCatalog,
  publishedCalendar,
  type ModuleState,
  type StudyData,
} from "@studium-autopilot/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanText, press, renderUi, testEnv, textOf } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

const TODAY = "2027-01-02";
const now = { study: {} as StudyData };
const setModuleState = vi.fn();
vi.mock("../../state/store", () => ({
  useActions: () => ({ study: { setModuleState } }),
  useSnapshotSelector: (select: (s: object) => unknown) => select(now),
}));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: TODAY, now: { date: TODAY, minute: 600 }, ms: 0 }) }));
import { ExamRows } from "./ExamRows";
import { FocusListScreen } from "./FocusListScreen";
import { FocusScreen } from "./FocusScreen";
import { FreeAttemptScreen } from "./FreeAttemptScreen";

const law = bundledCatalog("stex-rechtswissenschaft-po2019");

function studyOf(studyStart: string | null, modules: ModuleState[] = [], leaveSemesters: string[] = []): StudyData {
  const profile = profileInCatalog(law, { programme: law.id, studyStart, track: "open", leaveSemesters });
  return { catalog: law, modules, courses: [], calendar: publishedCalendar(), profile } as unknown as StudyData;
}

const chosen = (countsIn: string): ModuleState => ({ code: "SPB", status: "open", countsIn });

function rows(study: StudyData, code?: string): string {
  return renderUi(<ExamRows study={study} today={TODAY} {...(code ? { code } : {})} />).text();
}

describe("Studium's Examen for law", () => {
  it("says nothing before the 4th semester, unless a Schwerpunkt is chosen", () => {
    expect(rows(studyOf("WS 2026/27"))).toBe("");
    expect(rows(studyOf("WS 2025/26"))).toBe("");
    expect(rows(studyOf("SS 2025"))).toContain("noch offen, 13 Bereiche zur Wahl");
    expect(rows(studyOf("WS 2026/27", [chosen("2")]))).toContain("2 Zivilverfahrens- und Insolvenzrecht");
  });

  it("names the area with its next day to register, and the Freiversuch's last exam", () => {
    const text = rows(studyOf("WS 2024/25", [chosen("7a")]));
    expect(text).toContain("7a Kriminalwissenschaften");
    expect(text).toContain("nächste Anmeldung bis 30.06.2027");
    expect(text).toContain("spätestens Herbst 2028");
  });

  it("with a leave semester gives the Meldefrist of the earlier exam and says it may be a later one", () => {
    const text = rows(studyOf("WS 2023/24", [], ["SS 2025"]));
    expect(text).toContain("spätestens Herbst 2027");
    expect(text).toContain("oder später, je nach Urlaubssemester");
    expect(text).toContain("Meldefrist 30.04.2027");
  });

  it("stays while the running semester is leave, which the Freiversuch counts", () => {
    const text = rows(studyOf("WS 2023/24", [], ["WS 2026/27"]));
    expect(text).toContain("noch offen, 13 Bereiche zur Wahl");
    expect(text).toContain("Meldefrist 30.04.2027");
  });

  it("turns to the Notenverbesserung once the Staatsprüfung is passed, and drops the day to register once the Universitätsprüfung is", () => {
    const text = rows(
      studyOf("WS 2022/23", [chosen("7a"), { code: "StP", status: "passed" }, { code: "UP SPB", status: "passed" }]),
    );
    expect(text).toContain("Notenverbesserung");
    expect(text).not.toContain("Freiversuch");
    expect(text).not.toContain("nächste Anmeldung");
    // Which exam that is hangs on when it was passed, so none is named.
    expect(text).toContain("spätestens in der übernächsten Prüfung nach dem Bestehen");
    expect(text).not.toMatch(/(?:Herbst|Frühjahr) 20\d\d|Meldefrist/);
  });

  it("stands on the pages of its Leistungen in any semester, and on no other", () => {
    const first = studyOf("WS 2026/27");
    expect(rows(first, "SPB")).toContain("noch offen");
    expect(rows(first, "UP SPB")).toContain("noch offen");
    expect(rows(first, "StP")).toContain("Freiversuch");
    expect(rows(first, "V SachenR")).toBe("");
  });
});

describe("a Schwerpunktbereich's page", () => {
  beforeEach(() => setModuleState.mockClear());
  const page = (id: string, study = studyOf("WS 2024/25")) => {
    now.study = study;
    return renderUi(<FocusScreen />, { params: { bereich: id } });
  };

  it("shows its courses by semester, the exam with its days, and whom to ask", () => {
    const text = page("7a").text();
    const order = [
      "Pflichtfächer im Wintersemester",
      "Kriminologie I",
      "Pflichtfächer im Sommersemester",
      "Strafvollzug",
    ];
    expect(order.map((part) => text.indexOf(part))).toEqual(
      order.map((part) => text.indexOf(part)).sort((a, b) => a - b),
    );
    expect(text).toContain("darin alle Pflichtfächer (10 SWS)");
    expect(text).toContain("Herbst 2027: Anmeldung bis 30.06.2027");
    expect(text).toContain("Klausur am 21.09.2027");
    expect(text).not.toContain("Studienarbeit zugeteilt");
    // Who registered for spring still has its days, and never an invitation to register for it.
    expect(text).toContain("Frühjahr 2027: Anmeldung war bis 15.12.2026");
    expect(text).toContain("Klausur am 16.03.2027");
    expect(text).toContain("Prof. Dr. Jörg Kinzig");
  });

  it("names the form each area has, and the days of a Studienarbeit only where there is one", () => {
    expect(page("2").text()).toContain("Schriftlicher Teil: Studienarbeit");
    expect(page("2").text()).toContain("Studienarbeit zugeteilt bis 31.07.2027");
    expect(page("4b").text()).not.toContain("Klausur am");
    expect(page("4b").text()).toContain("Mündliche Prüfung voraussichtlich 06.12.2027 bis 22.12.2027");
    expect(page("5").text()).toContain("Du wählst zwischen Klausur und Studienarbeit");
    // 4a gives the Studienarbeit up: its last one is handed out before the ordinance's own last day.
    expect(page("4a").text()).toContain("gibt die Fakultät hier noch bis 16.06.2027 aus");
    expect(page("4a").text()).toContain("Studienarbeit zugeteilt bis 16.06.2027");
    expect(page("4a").text()).not.toMatch(/31\.07\.2027|31\. Juli/);
    expect(page("4b").text()).toContain("mindestens 3 der 4 Wahlpflichtfächer");
  });

  it("is chosen, switched to, and left open again", () => {
    press(page("7a").findByLabel("7a wählen"));
    expect(setModuleState).toHaveBeenLastCalledWith("SPB", { countsIn: "7a" });
    const mine = studyOf("WS 2024/25", [chosen("7a")]);
    press(page("2", mine).findByLabel("Zu 2 wechseln"));
    expect(setModuleState).toHaveBeenLastCalledWith("SPB", { countsIn: "2" });
    expect(page("7a", mine).text()).toContain("Dein Schwerpunktbereich");
    const list = renderUi(<FocusListScreen />);
    expect(list.text()).toContain("deine Wahl");
    press(list.findByLabel("Wahl wieder offen lassen"));
    expect(setModuleState).toHaveBeenLastCalledWith("SPB", { countsIn: undefined });
  });

  it("opens a course's page, and none for a Seminar whose theme changes", () => {
    const ui = page("7a");
    const row = (title: string) =>
      ui.all().filter((node) => typeof node.props.onPress === "function" && cleanText(textOf(node)).startsWith(title));
    expect(row("Seminar")).toEqual([]);
    row("Kriminologie I: Makro").forEach(press);
    expect(JSON.stringify(testEnv.pushed)).toContain("V Krim I");
    expect(page("9").text()).toContain("gibt es hier nicht");
  });
});

describe("the Freiversuch's page", () => {
  const page = (study: StudyData) => {
    now.study = study;
    return renderUi(<FreeAttemptScreen />).text();
  };

  it("counts from the study start and lists all seven reasons", () => {
    const text = page(studyOf("WS 2024/25"));
    expect(text).toContain("Spätestens in der StaatsprüfungHerbst 2028");
    expect(text).toContain("gezählt ab dem WS 2024/25 ohne Unterbrechung");
    expect(text).not.toContain("Urlaubssemester zählt");
    expect(text.match(/§ 22 Abs\. 2 Nr\. \d/g)).toHaveLength(7);
    expect(text).toContain("Beim ersten Mal bestehen, spätestens in der StaatsprüfungHerbst 2029");
  });

  it("with leave names both readings and who decides", () => {
    const text = page(studyOf("WS 2023/24", [], ["SS 2025"]));
    expect(text).toContain("Herbst 2027");
    expect(text).toContain("Meldefrist bis 30.04.2027");
    expect(text).toContain("Dein Urlaubssemester SS 2025 zählt dabei mit.");
    expect(text).toContain("dann wäre es Frühjahr 2028. Das entscheidet das Landesjustizprüfungsamt");
  });

  it("never says that one is lost", () => {
    const late = page(studyOf("WS 2022/23"));
    expect(late).toContain("Letzter Termin nach Semestern gezähltHerbst 2026");
    expect(late).toContain("kommt nur infrage, wenn Semester aus einem der Gründe unten nicht zählen");
    expect(late).not.toMatch(/verloren|erlischt|zugelassen|nicht mehr möglich/);
    expect(page(studyOf("WS 2020/21"))).toContain("SS 2020 bis SS 2021 zählen nicht mit");
    expect(late).not.toContain("SS 2020 bis");
  });

  it("names no exam of the student's own for the repetition once the Staatsprüfung is passed", () => {
    const text = page(studyOf("WS 2022/23", [{ code: "StP", status: "passed" }]));
    expect(text).toContain("spätestens in der übernächsten Prüfung");
    expect(text).toContain("Diese Semester zählen nicht mit");
    expect(text).not.toMatch(/Dein Freiversuch|Staatsprüfung(?:Herbst|Frühjahr)|Meldefrist (?:bis|war)/);
  });

  it("asks for the study start where it is missing", () => {
    expect(page(studyOf(null))).toContain("Studienbeginn eintragen");
  });
});
