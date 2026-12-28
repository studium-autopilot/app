/**
 * The consent names everything the app sends: each field of the snapshot and of the documents' text is listed under the row and
 * the words that name it. A field the types gain fails the typecheck here until words cover it, one a linked device sends beyond
 * the types fails the test, and so do words that leave their row. `consentCalls.test.ts` holds what each call to the server takes.
 */
import { AGENT_PLAN_ROWS, type AgentSnapshot } from "@studium-autopilot/core";
import type { TextSource } from "@studium-autopilot/connector/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { agentSnapshotOf } from "../../services/connector/agentInput";
import { closeStores, DEMO_REFRESH_TEST_MS, linked } from "../../state/testing/connectorStore";
import { CONSENT_GROUPS } from "./consentText";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

type Plain = string | number | boolean | null | undefined;
/** A type's fields as dotted paths: objects by their keys, lists by their items, a list of plain values or page ranges as one. */
type FieldsOf<T, P extends string = ""> = [NonNullable<T>] extends [
  Plain | readonly Plain[] | readonly (readonly number[])[],
]
  ? P
  : NonNullable<T> extends readonly (infer Item)[]
    ? FieldsOf<Item, P>
    : {
        [K in keyof NonNullable<T> & string]-?: FieldsOf<NonNullable<T>[K], P extends "" ? K : `${P}.${K}`>;
      }[keyof NonNullable<T> & string];
/** Everything about the student that leaves the device for the assistant: the snapshot and the documents' text. */
type SentField = FieldsOf<AgentSnapshot> | `text.${FieldsOf<TextSource>}`;

/** Each field the app sends, under the row and the words of its full text that name it. */
const NAMED = {
  "Module, Noten, Fortschritt": {
    "Deinen Studiengang": ["profile.programme.id", "profile.programme.name"],
    "mit der gewählten Variante": ["profile.track", "modules.inPlan"],
    "dein Fachsemester": ["profile.studySemester"],
    "Deine Module mit Status": ["modules.code", "modules.name", "modules.status"],
    Noten: ["modules.grade", "modules.points"],
    ECTS: ["modules.ects"],
    Versuch: ["modules.attempt"],
    "geplantem Semester": ["modules.semester"],
    "dem Bereich, in dem sie zählen": ["modules.countsIn"],
    "deine Zielnote": [
      "progress.grade.target",
      "progress.grade.outlook",
      "progress.grade.needs",
      "progress.grade.points.target",
      "progress.grade.points.outlook",
      "progress.grade.points.needs",
    ],
    "deinen Fortschritt im Studium": [
      "progress.ects.earned",
      "progress.ects.total",
      "progress.ects.blocks.name",
      "progress.ects.blocks.earned",
      "progress.ects.blocks.min",
      "progress.ects.blocks.max",
      "progress.grade.current",
      "progress.grade.groups.weight",
      "progress.grade.groups.ects",
      "progress.grade.groups.mean",
      "progress.grade.groups.points",
      "progress.grade.points.current",
      "progress.grade.mixedScales",
      "progress.grade.partsMissing",
      "progress.grade.parts.name",
      "progress.grade.parts.grade",
      "progress.grade.parts.points",
      "progress.grade.parts.weight",
      "progress.grade.parts.ects",
      "progress.orientation.met",
      "progress.orientation.ects",
      "progress.orientation.required",
      "progress.orientation.deadline",
      "progress.orientation.kind",
      "progress.orientation.parts.name",
      "progress.orientation.parts.met",
      "progress.orientation.parts.ects",
      "progress.orientation.parts.required",
      "progress.orientation.parts.deadline",
      "progress.orientation.parts.kind",
      "progress.areas.name",
      "progress.areas.ects",
      "progress.areas.min",
      "progress.areas.max",
      "progress.areas.state",
      "progress.milestones.kind",
      "progress.milestones.part",
      "progress.milestones.date",
      "progress.milestones.done",
      "progress.milestones.past",
      "progress.milestones.estimated",
    ],
  },
  "Stundenplan und Termine": {
    "Deinen Stundenplan": [
      "lessons.date",
      "lessons.start",
      "lessons.end",
      "lessons.module",
      "lessons.title",
      "lessons.kind",
      "lessons.group",
      "lessons.room",
      "lessons.online",
      "lessons.source",
      "lessons.link",
    ],
    "mit Ausfällen und Raumänderungen": [
      "lessons.status",
      "lessons.usual.room",
      "lessons.usual.start",
      "lessons.usual.end",
      "lessons.cancelledBy",
      "changes.kind",
      "changes.date",
      "changes.module",
      "changes.title",
      "changes.courseKind",
      "changes.before.start",
      "changes.before.end",
      "changes.before.room",
      "changes.before.cancelled",
      "changes.after.start",
      "changes.after.end",
      "changes.after.room",
      "changes.after.cancelled",
    ],
    "was im Semester-Chat steht, als inoffiziell markiert": [
      "lessons.unofficial.status",
      "lessons.unofficial.start",
      "lessons.unofficial.end",
      "lessons.unofficial.room",
      "dates.unofficial",
    ],
    "Termine, Fristen": [
      "dates.id",
      "dates.kind",
      "dates.title",
      "dates.date",
      "dates.endDate",
      "dates.start",
      "dates.end",
      "dates.place",
      "dates.module",
      "dates.source",
      "dates.estimated",
      "dates.peerFeedback",
      "dates.info",
      "dates.link",
    ],
    "auch was du als erledigt markiert hast": ["dates.done"],
    Prüfungen: ["dates.exam.sitting", "dates.exam.interimTest"],
    Anmeldungen: [
      "dates.registration.opens",
      "dates.registration.opensAt",
      "dates.registration.closes",
      "dates.registration.closesAt",
      "dates.registration.phase",
      "dates.registration.registered",
    ],
  },
  "Lernplan und To-dos": {
    "Deine To-dos": ["todos.text", "todos.module", "todos.due", "todos.done"],
    "deinen Lernplan": [
      "plan.today.date",
      "plan.today.picks.kind",
      "plan.today.picks.module",
      "plan.today.picks.title",
      "plan.today.picks.pages",
      "plan.today.picks.minutes",
      "plan.modules.code",
      "plan.modules.semester",
      "plan.modules.thisWeek",
      "plan.modules.status",
      "plan.modules.exam",
      "plan.modules.examEstimated",
      "plan.modules.expected",
    ],
    "mit seinen Kapiteln": [
      "plan.modules.chapters",
      "plan.modules.next",
      "plan.modules.chaptersLeftOut",
      "plan.modules.chapterList.id",
      "plan.modules.chapterList.number",
      "plan.modules.chapterList.title",
      "plan.modules.chapterList.partsLeftOut",
      "plan.modules.chapterList.parts.id",
      "plan.modules.chapterList.parts.number",
      "plan.modules.chapterList.parts.title",
    ],
    "deinen Haken": [
      "plan.modules.understood",
      "plan.modules.progress",
      "plan.modules.chapterList.understood",
      "plan.modules.chapterList.parts.understood",
    ],
    "deiner Lernzeit für heute": ["plan.today.minutes"],
    "wann du alles verstanden haben willst („Alles verstanden nach“: 60, 70 oder 80 % der Zeit bis zur Prüfung)": [
      "plan.settings.share",
      "plan.settings.used",
      "plan.modules.target",
    ],
  },
  "Lernstand der Karteikarten": {
    "Wie viele Karteikarten fällig sind": [
      "cards.due.new",
      "cards.due.review",
      "cards.due.learning",
      "cards.decks.due",
    ],
    "je Stapel mit seinem Namen": ["cards.decks.name", "cards.decks.module"],
    "wie viele Karten neu, im Lernen, jung, gefestigt oder ausgesetzt sind": [
      "cards.decks.stats.cards.new",
      "cards.decks.stats.cards.learning",
      "cards.decks.stats.cards.young",
      "cards.decks.stats.cards.mature",
      "cards.decks.stats.cards.suspended",
    ],
    "ob er pausiert ist": ["cards.decks.paused", "cards.decks.stats.cards.paused"],
    "wie oft du in den letzten 7 und 30 Tagen Karten gelernt und wie oft davon gewusst hast": [
      "cards.decks.stats.ratings.days7.total",
      "cards.decks.stats.ratings.days7.correct",
      "cards.decks.stats.ratings.days30.total",
      "cards.decks.stats.ratings.days30.correct",
    ],
    "wie viel du behältst": ["cards.decks.stats.recall.total", "cards.decks.stats.recall.correct"],
    "wie viele Karten dir schwerfallen": ["cards.decks.stats.leeches"],
    "wann du zuletzt damit gelernt hast": ["cards.decks.stats.lastDay"],
  },
  "Kartenstapel löschen": { "dafür sieht er zu jedem Stapel eine Kennung": ["cards.decks.id"] },
  "Text deiner PDFs aus ILIAS": {
    "Den Text der PDF-Unterlagen aus ILIAS, die die App geladen hat, Seite für Seite": ["text.pages"],
    "damit er darin suchen und Seiten lesen kann: die neuesten zuerst, zusammen bis 3 MB": ["text.id"],
    "mit Titel, Modul, Ordner und Änderungsdatum": ["text.title", "text.module", "text.path", "text.changed"],
  },
  "Neues aus ILIAS": {
    "die Titel neuer und geänderter Unterlagen": [
      "documents.files.title",
      "documents.files.module",
      "documents.files.kind",
      "documents.files.changedPages",
      "documents.files.date",
      "documents.files.link",
    ],
    "mit dem Ordner ihres Kurses": ["documents.files.folder"],
    "die Titel anderer neuer Einträge wie Foren, Tests oder Übungen": [
      "documents.items.kind",
      "documents.items.title",
      "documents.items.module",
      "documents.items.date",
      "documents.items.link",
    ],
    "kurze Auszüge geänderter Kursseiten": [
      "documents.coursePages.course",
      "documents.coursePages.module",
      "documents.coursePages.excerpt",
      "documents.coursePages.date",
      "documents.coursePages.link",
    ],
  },
  "Zustand der App": {
    "wann die App zuletzt aktualisiert hat": ["status.lastRefreshAt", "builtAt", "today"],
    "ob dabei etwas schiefging": ["status.problem"],
    "ob die Anmeldung bei der Uni klappt": ["status.uniLogin"],
  },
} as const satisfies Record<string, Record<string, readonly SentField[]>>;
/** The contract's version and the parts a builder couldn't make: nothing about the student. */
const ABOUT_NOBODY = [
  "v",
  "omitted",
  "known.lessons.from",
  "known.lessons.to",
  "known.dates.from",
  "known.dates.to",
] as const satisfies readonly SentField[];

type Values<T> = T[keyof T];
type FieldsNamed<T> = T extends readonly (infer Field)[] ? Field : never;
type Listed =
  | FieldsNamed<Values<{ [Row in keyof typeof NAMED]: Values<(typeof NAMED)[Row]> }>>
  | (typeof ABOUT_NOBODY)[number];
/** Compiles only while every field the app sends is listed; else the error names the ones that aren't. */
const unlisted: [Exclude<SentField, Listed>] extends [never] ? "none" : Exclude<SentField, Listed> = "none";

/** The fields a value carries, as `FieldsOf` names them; a null or an empty list carries none. */
function fieldsIn(value: unknown, path = ""): string[] {
  const plain = (item: unknown): boolean =>
    typeof item !== "object" || (Array.isArray(item) && item.every((page) => typeof page === "number"));
  if (value === null || value === undefined) return [];
  if (Array.isArray(value))
    return value.length === 0 ? [] : value.every(plain) ? [path] : value.flatMap((item) => fieldsIn(item, path));
  if (typeof value !== "object") return [path];
  return Object.entries(value).flatMap(([key, item]) => fieldsIn(item, path ? `${path}.${key}` : key));
}

describe("the fields the assistant gets", () => {
  it("stand in the full text of the row they are listed under, and every reading row has some", () => {
    const rows = CONSENT_GROUPS.flatMap((group) => group.rows);
    for (const [title, words] of Object.entries(NAMED)) {
      const text = rows.find((row) => row.title === title)?.text.join(" ") ?? "";
      for (const word of Object.keys(words)) expect(text, `${title}: ${word}`).toContain(word);
    }
    const reads = CONSENT_GROUPS.find((group) => group.label === "Was er liest")?.rows ?? [];
    expect(reads.filter((row) => !(row.title in NAMED)).map((row) => row.title)).toEqual([]);
  });

  it("lists every field the app sends, by type and as a linked device builds them", async () => {
    expect(unlisted).toBe("none");
    const listed = new Set<string>([
      ...Object.values(NAMED).flatMap((words) => Object.values(words).flat()),
      ...ABOUT_NOBODY,
    ]);
    const snapshot = (await linked()).store.getSnapshot();
    const sent = new Set(fieldsIn(agentSnapshotOf(snapshot, true, { rows: AGENT_PLAN_ROWS, reach: "wide" }, true)));
    expect([...sent].filter((field) => !listed.has(field))).toEqual([]);
    expect([...sent]).toEqual(expect.arrayContaining(["modules.semester", "progress.grade.target", "cards.decks.id"]));
  });
});
