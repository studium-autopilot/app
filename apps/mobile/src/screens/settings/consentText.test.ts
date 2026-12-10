/**
 * The consent names everything the app sends, in the app and on the connector's own page. Each field of the agent snapshot is
 * listed under the consent's words that name it; a field the snapshot gains fails `npm run typecheck` here (`unnamed`) until a
 * sentence of the consent names it, a sentence that goes fails the test, and so does a field the demo student's real snapshot
 * carries beyond the list. Each of those sentences has its short form on the page that the AI app opens for the code
 * (`apps/connector/src/pages.ts`): a sentence without one fails the typecheck (`ON_THE_PAGE`), a short form the page drops the test.
 * What the assistant may send, a deck of cards, is said in the app (`SENDS`) at the server's own lifetime of a deck, and not on the
 * page: it shows before the code names a link, and a link whose app never announced decks (1.0.0) can't be sent one. What it may
 * change in the Lernplan (`PLAN`) is said in the app at length and on the page with the condition that keeps it true for 1.0.0's
 * links too. A student who linked under an older consent is told, in the consent's own words, what each later version added.
 */
import { DECK_DAYS, MAX_TEXT_PACK_BYTES } from "@studium-autopilot/connector/client";
import type { AgentSnapshot, Clock } from "@studium-autopilot/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderPage } from "../../../../connector/src/pages";
import { agentSnapshotOf } from "../../services/connector/agentInput";
import { createTestEnvironment } from "../../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "../../state/appStore";
import { DECK_ARRIVAL_DAYS } from "../../state/deckArrivals";
import { CONSENT_PARTS, consentNotice } from "./consentText";
import { DEMO_REFRESH_TEST_MS, FIRST_REFRESH_MS } from "../../state/testing/connectorStore";

// The demo's first refresh takes minutes when the machine is busy.
vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

type Plain = string | number | boolean | null | undefined;
/** A type's fields as dotted paths: objects by their keys, lists by their items, a list of plain values or page ranges as one. */
type FieldsOf<T, P extends string = ""> = [NonNullable<T>] extends [Plain | readonly Plain[] | readonly (readonly number[])[]]
  ? P
  : NonNullable<T> extends readonly (infer Item)[]
    ? FieldsOf<Item, P>
    : { [K in keyof NonNullable<T> & string]-?: FieldsOf<NonNullable<T>[K], P extends "" ? K : `${P}.${K}`> }[keyof NonNullable<T> & string];
type SnapshotField = FieldsOf<AgentSnapshot>;

/** Each field the app sends, under the words of "Was dein Assistent lesen kann" that name it. */
const NAMED = {
  "Deinen Studiengang und dein Fachsemester": ["profile.programme.id", "profile.programme.name", "profile.studySemester", "profile.track"],
  "Deinen Stundenplan mit Ausfällen und Raumänderungen": [
    "lessons.date", "lessons.start", "lessons.end", "lessons.module", "lessons.title", "lessons.kind", "lessons.group", "lessons.room",
    "lessons.online", "lessons.status", "lessons.usual.room", "lessons.usual.start", "lessons.usual.end", "lessons.cancelledBy",
    "lessons.source", "lessons.link", "changes.kind", "changes.date", "changes.module", "changes.title", "changes.courseKind",
    "changes.before.start", "changes.before.end", "changes.before.room", "changes.before.cancelled",
    "changes.after.start", "changes.after.end", "changes.after.room", "changes.after.cancelled",
  ],
  "was im Semester-Chat steht, als inoffiziell markiert": ["lessons.unofficial.status", "lessons.unofficial.start", "lessons.unofficial.end", "lessons.unofficial.room", "dates.unofficial"],
  "Termine, Fristen, Prüfungen und Anmeldungen": [
    "dates.id", "dates.kind", "dates.title", "dates.date", "dates.endDate", "dates.start", "dates.end", "dates.place", "dates.module",
    "dates.source", "dates.estimated", "dates.peerFeedback", "dates.done", "dates.registration.opens", "dates.registration.opensAt",
    "dates.registration.closes", "dates.registration.closesAt", "dates.registration.phase", "dates.registration.registered",
    "dates.exam.sitting", "dates.exam.interimTest", "dates.info", "dates.link",
  ],
  "Deine Module mit Status, Noten und ECTS": ["modules.code", "modules.name", "modules.ects", "modules.status", "modules.inPlan", "modules.grade", "modules.attempt", "modules.semester", "modules.countsIn"],
  "deinen Fortschritt im Studium": [
    "progress.ects.earned", "progress.ects.total", "progress.ects.blocks.name", "progress.ects.blocks.earned", "progress.ects.blocks.min",
    "progress.ects.blocks.max", "progress.grade.current", "progress.grade.groups.weight", "progress.grade.groups.ects",
    "progress.grade.groups.mean", "progress.grade.target", "progress.grade.outlook", "progress.grade.needs", "progress.orientation.met",
    "progress.orientation.ects", "progress.orientation.required", "progress.orientation.deadline", "progress.areas.name",
    "progress.areas.ects", "progress.areas.min", "progress.areas.max", "progress.areas.state", "progress.milestones.kind",
    "progress.milestones.date", "progress.milestones.done", "progress.milestones.past", "progress.milestones.estimated",
  ],
  "Deine To-dos": ["todos.text", "todos.module", "todos.due", "todos.done"],
  "deinen Lernplan": [
    "plan.today.date", "plan.today.minutes", "plan.today.picks.kind", "plan.today.picks.module", "plan.today.picks.title",
    "plan.today.picks.pages", "plan.today.picks.minutes", "plan.modules.code", "plan.modules.chapters", "plan.modules.understood",
    "plan.modules.thisWeek", "plan.modules.status", "plan.modules.next", "plan.modules.exam", "plan.modules.examEstimated",
    "plan.modules.progress", "plan.modules.expected",
  ],
  "mit seinen Kapiteln": [
    "plan.modules.semester", "plan.modules.chaptersLeftOut", "plan.modules.chapterList.id", "plan.modules.chapterList.number",
    "plan.modules.chapterList.title", "plan.modules.chapterList.partsLeftOut", "plan.modules.chapterList.parts.id",
    "plan.modules.chapterList.parts.number", "plan.modules.chapterList.parts.title",
  ],
  "deinen Haken": ["plan.modules.chapterList.understood", "plan.modules.chapterList.parts.understood"],
  "wann du alles verstanden haben willst („Alles verstanden nach“: 60, 70 oder 80 % der Zeit bis zur Prüfung)": [
    "plan.settings.share", "plan.settings.used", "plan.modules.target",
  ],
  "Wie viele Karteikarten fällig sind": ["cards.due.new", "cards.due.review", "cards.due.learning", "cards.decks.due"],
  "je Stapel mit seinem Namen": ["cards.decks.name", "cards.decks.module"],
  "wie viele Karten neu, im Lernen, jung, gefestigt oder ausgesetzt sind": [
    "cards.decks.stats.cards.new", "cards.decks.stats.cards.learning", "cards.decks.stats.cards.young", "cards.decks.stats.cards.mature",
    "cards.decks.stats.cards.suspended",
  ],
  "ob er pausiert ist": ["cards.decks.paused", "cards.decks.stats.cards.paused"],
  "wie oft du in den letzten 7 und 30 Tagen Karten gelernt und wie oft davon gewusst hast": [
    "cards.decks.stats.ratings.days7.total", "cards.decks.stats.ratings.days7.correct", "cards.decks.stats.ratings.days30.total",
    "cards.decks.stats.ratings.days30.correct",
  ],
  "wie viel du behältst": ["cards.decks.stats.recall.total", "cards.decks.stats.recall.correct"],
  "wie viele Karten dir schwerfallen": ["cards.decks.stats.leeches"],
  "wann du zuletzt damit gelernt hast": ["cards.decks.stats.lastDay"],
  "die Titel neuer und geänderter Unterlagen": ["documents.files.title", "documents.files.module", "documents.files.kind", "documents.files.changedPages", "documents.files.date", "documents.files.link"],
  "mit dem Ordner ihres Kurses": ["documents.files.folder"],
  "die Titel anderer neuer Einträge wie Foren, Tests oder Übungen": ["documents.items.kind", "documents.items.title", "documents.items.module", "documents.items.date", "documents.items.link"],
  "kurze Auszüge geänderter Kursseiten": ["documents.coursePages.course", "documents.coursePages.module", "documents.coursePages.excerpt", "documents.coursePages.date", "documents.coursePages.link"],
  "wann die App zuletzt aktualisiert hat": ["status.lastRefreshAt", "builtAt", "today"],
  "ob dabei etwas schiefging": ["status.problem"],
  "ob die Anmeldung bei der Uni klappt": ["status.uniLogin"],
} as const satisfies Record<string, readonly SnapshotField[]>;
/** The contract's version and the parts a builder couldn't make: nothing about the student. */
const ABOUT_NOBODY = ["v", "omitted"] as const satisfies readonly SnapshotField[];

/** The fields each consent version added (the plan's came with the assistant's plan writes, version 3); all others are 1.0.0's. */
const ADDED_IN: Readonly<Record<2 | 3, (field: string) => boolean>> = {
  2: (field) => field === "cards.decks.paused" || field.startsWith("cards.decks.stats."),
  3: (field) => field.startsWith("plan.settings.") || /^plan\.modules\.(semester|target|exam|progress|expected|chapter(List|sLeftOut))/.test(field),
};

type Named = (typeof NAMED)[keyof typeof NAMED][number] | (typeof ABOUT_NOBODY)[number];
/** Compiles only while every field of the snapshot is named; else the error names the fields that aren't. */
const unnamed: [Exclude<SnapshotField, Named>] extends [never] ? "none" : Exclude<SnapshotField, Named> = "none";

/** Each sentence of `NAMED` as the connector's consent page says it, shorter: the page is read before typing the code. */
const ON_THE_PAGE = {
  "Deinen Studiengang und dein Fachsemester": "Studiengang und Fachsemester",
  "Deinen Stundenplan mit Ausfällen und Raumänderungen": "Stundenplan mit Ausfällen und Raumänderungen",
  "was im Semester-Chat steht, als inoffiziell markiert": "auch Inoffizielles aus dem Semester-Chat",
  "Termine, Fristen, Prüfungen und Anmeldungen": "Termine, Fristen, Prüfungen und Anmeldungen",
  "Deine Module mit Status, Noten und ECTS": "Module mit Status, Noten und ECTS",
  "deinen Fortschritt im Studium": "Fortschritt im Studium",
  "Deine To-dos": "To-dos",
  "deinen Lernplan": "Lernplan",
  "mit seinen Kapiteln": "Lernplan mit Kapiteln, Haken und „Alles verstanden nach“",
  "deinen Haken": "Lernplan mit Kapiteln, Haken und „Alles verstanden nach“",
  "wann du alles verstanden haben willst („Alles verstanden nach“: 60, 70 oder 80 % der Zeit bis zur Prüfung)": "Lernplan mit Kapiteln, Haken und „Alles verstanden nach“",
  "Wie viele Karteikarten fällig sind": "wie viele Karteikarten fällig sind",
  "je Stapel mit seinem Namen": "je Stapel mit Namen",
  "wie viele Karten neu, im Lernen, jung, gefestigt oder ausgesetzt sind": "Karten nach Lernstand",
  "ob er pausiert ist": "ob pausiert",
  "wie oft du in den letzten 7 und 30 Tagen Karten gelernt und wie oft davon gewusst hast": "Gelerntes und Gewusstes der letzten 7 und 30 Tage",
  "wie viel du behältst": "wie viel du behältst",
  "wie viele Karten dir schwerfallen": "schwierige Karten",
  "wann du zuletzt damit gelernt hast": "wann zuletzt gelernt",
  "die Titel neuer und geänderter Unterlagen": "Titel neuer und geänderter Unterlagen",
  "mit dem Ordner ihres Kurses": "mit ihrem Kursordner",
  "die Titel anderer neuer Einträge wie Foren, Tests oder Übungen": "Titel anderer neuer Einträge wie Foren oder Tests",
  "kurze Auszüge geänderter Kursseiten": "kurze Auszüge geänderter Kursseiten",
  "wann die App zuletzt aktualisiert hat": "wann die App zuletzt aktualisiert hat",
  "ob dabei etwas schiefging": "ob dabei etwas schiefging",
  "ob die Anmeldung bei der Uni klappt": "ob die Uni-Anmeldung klappt",
} as const satisfies Record<keyof typeof NAMED, string>;

/**
 * What "Was dein Assistent dir schicken kann" must say, each against docs/connector.md › Inbox: what comes (a deck), what the
 * server does with it and for how long, that the app adds it on its own as a new deck, only from confirmed connections, where the
 * student sees it with Rückgängig and for how long, and what Trennen deletes.
 */
const SENDS = {
  label: "Was dein Assistent dir schicken kann",
  app: [
    "Kartenstapel für Karteikarten",
    "liest der Server einen Stapel unverschlüsselt, um ihn zu prüfen",
    "bewahrt ihn dann verschlüsselt auf, bis die App ihn abholt",
    `höchstens ${DECK_DAYS} Tage`,
    "Die App legt ihn von selbst als neuen Stapel an",
    "nur von Verbindungen, die du bestätigt hast",
    "an deinen anderen Karten ändert er nichts",
    `Unter Karteikarten zeigt sie dir ${DECK_ARRIVAL_DAYS} Tage lang, welcher Stapel neu ist, mit „Rückgängig“, das ihn wieder löscht`,
    "„Trennen“ bei der Verbindung, die ihn geschickt hat, löscht einen Stapel, der noch wartet, sofort; angelegte bleiben",
  ],
} as const;

/**
 * What "Was dein Assistent im Lernplan ändern kann" must say, each against docs/connector.md › Inbox: what changes (ticks
 * and the share, by the settings sheet's own words and choices: never the Zielnote, which the sheet doesn't offer), what the
 * server does with a change and for how long (7 days), that only confirmed connections' changes are applied, where the student
 * sees them with Rückgängig, that the student's later edit wins, what Trennen does, and that nothing else changes. The reading
 * part's last sentence and the page's say the same in few words (`CHANGES`).
 */
const PLAN = {
  label: "Was dein Assistent im Lernplan ändern kann",
  app: [
    "Kapitel und Unterkapitel als verstanden abhaken oder Haken entfernen",
    "„Alles verstanden nach“ auf 60, 70 oder 80 % der Zeit bis zur Prüfung stellen",
    "liest der Server die Änderung und deinen Lernplan unverschlüsselt, um sie zu prüfen",
    "bewahrt sie dann verschlüsselt auf, bis die App sie abholt, höchstens 7 Tage",
    "Die App übernimmt sie von selbst, aber nur von Verbindungen, die du bestätigt hast",
    "zeigt dir auf Heute und im Lernplan, was sich geändert hat, mit „Rückgängig“",
    "Was du selbst änderst, nachdem er sie geschickt hat, bleibt",
    "„Trennen“ bei der Verbindung, die sie geschickt hat, löscht ihre wartenden Änderungen sofort; übernommene bleiben",
    "Sonst ändert er nichts.",
  ],
} as const;
const CHANGES = "nur Haken und „Alles verstanden nach“ in deinem Lernplan";

/** What the connector's consent page says the client reads, as a student sees it before typing the code. */
function pageReads(): string {
  const { body } = renderPage({ kind: "consent", session: "s", client: { id: "https://claude.ai/x", kind: "web", host: "claude.ai" }, formAction: "https://claude.ai" });
  return /<p>(Es liest:[^<]*)<\/p>/.exec(body)?.[1] ?? "";
}

/** The fields a snapshot carries, as `FieldsOf` names them; a null or an empty list carries none. */
function fieldsOf(value: unknown, path = ""): string[] {
  const plain = (item: unknown) => typeof item !== "object" || item === null || (Array.isArray(item) && item.every((page) => typeof page === "number"));
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.length === 0 ? [] : value.every(plain) ? [path] : value.flatMap((item) => fieldsOf(item, path));
  if (typeof value === "object") return Object.entries(value).flatMap(([key, item]) => fieldsOf(item, path ? `${path}.${key}` : key));
  return [path];
}

const NOON: Clock = { now: () => Date.UTC(2026, 10, 11, 11, 0) };
const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** The demo student after the first refresh, with a deck and a to-do of their own. */
async function demo(): Promise<AppStoreHandle> {
  const store = createAppStore(createTestEnvironment().deps(NOON));
  stores.push(store);
  await store.ready;
  await store.actions.saveUniLogin("demo", "x");
  await vi.waitFor(() => expect(store.getSnapshot().connections.refresh).toMatchObject({ running: false, lastSuccessAt: NOON.now() }), { timeout: FIRST_REFRESH_MS });
  await store.actions.addDeck({ title: "Statistik", moduleCode: "S110" });
  await store.actions.addTodo({ text: "Blatt 3 abgeben", moduleCode: "S110" });
  return store;
}

describe("the consent", () => {
  it("has each sentence that names a part of the snapshot, and names each field once", () => {
    expect(unnamed).toBe("none");
    const reads = CONSENT_PARTS.find((part) => part.label === "Was dein Assistent lesen kann")?.text ?? "";
    expect(Object.keys(NAMED).filter((words) => !reads.includes(words))).toEqual([]);
    const listed = [...Object.values(NAMED).flat(), ...ABOUT_NOBODY];
    expect(listed.filter((field, at) => listed.indexOf(field) !== at)).toEqual([]);
  });

  it("names every field the demo student's snapshot carries, the deck names, ILIAS items and folders among them", async () => {
    const sent = new Set(fieldsOf(agentSnapshotOf((await demo()).getSnapshot(), true)));
    const listed = new Set<string>([...Object.values(NAMED).flat(), ...ABOUT_NOBODY]);
    expect([...sent].filter((field) => !listed.has(field))).toEqual([]);
    expect([...sent]).toEqual(expect.arrayContaining(["cards.decks.name", "documents.files.folder", "documents.items.title", "status.uniLogin", "status.lastRefreshAt"]));
  });

  it("is on the connector's page too, each sentence in its short form, and the page says what the client can change and when", () => {
    const reads = pageReads();
    expect(Object.entries(ON_THE_PAGE).filter(([, words]) => !reads.includes(words))).toEqual([]);
    // Ticks and the share only, and only once the app said so: true for a 1.0.0 link too, for which no client can change anything.
    expect(reads.endsWith(`Ändern kann es ${CHANGES}, und erst, wenn die App dir das gesagt hat; die App zeigt dir jede Änderung mit „Rückgängig“.`)).toBe(true);
  });

  it("says what the assistant can send, fourth, after what it reads and where the data lie, in the app and not on the page", () => {
    const labels = CONSENT_PARTS.map((part) => part.label);
    expect(labels).toEqual(["Was dein Assistent lesen kann", "Was nicht dabei ist", "Wo die Daten liegen", SENDS.label, PLAN.label, "Was der Anbieter deines Assistenten damit macht", "Löschen"]);
    const sends = CONSENT_PARTS.find((part) => part.label === SENDS.label)?.text ?? "";
    expect(SENDS.app.filter((words) => !sends.includes(words))).toEqual([]);
    expect(pageReads()).not.toMatch(/schick|Kartenstapel/);
  });

  it("names the documents' text in the reading part, with its cap, and on the page with the condition that keeps it true", () => {
    const reads = CONSENT_PARTS.find((part) => part.label === "Was dein Assistent lesen kann")?.text ?? "";
    expect(reads).toContain("Den Text der PDF-Unterlagen aus ILIAS, die die App geladen hat, Seite für Seite");
    expect(reads).toContain(`bis ${MAX_TEXT_PACK_BYTES / 1_000_000} MB`);
    expect(CONSENT_PARTS.find((part) => part.label === "Was nicht dabei ist")?.text).not.toContain("Inhalt deiner Unterlagen");
    expect(pageReads()).toContain("sobald die App dir das gesagt hat, den Text der geladenen PDF-Unterlagen (die neuesten, bis 3 MB)");
  });

  it("says what the assistant can change in the Lernplan, fifth, and nothing else, in the reading part too", () => {
    const changes = CONSENT_PARTS.find((part) => part.label === PLAN.label)?.text ?? "";
    expect(PLAN.app.filter((words) => !changes.includes(words))).toEqual([]);
    expect(changes).not.toMatch(/Zielnote|Anteil|unter Lernen/);
    expect(CONSENT_PARTS.find((part) => part.label === "Was dein Assistent lesen kann")?.text.endsWith(`Ändern kann er ${CHANGES}.`)).toBe(true);
  });

  it.each([
    { from: 4, title: "Neu: Text deiner Unterlagen", added: 0, parts: ["Was nicht dabei ist"] },
    { from: 3, title: "Neu: Unterlagen und Kartenstapel", added: 0, parts: [SENDS.label, "Was nicht dabei ist"] },
    { from: 2, title: "Neu: Unterlagen, Lernplan und Kartenstapel", added: 4, parts: [PLAN.label, SENDS.label, "Was nicht dabei ist"] },
    { from: 1, title: "Neu: Unterlagen, Lernstand, Kartenstapel und Lernplan", added: 10, parts: [SENDS.label, PLAN.label, "Was nicht dabei ist"] },
  ])("tells a student who linked under version $from once what came since, in the consent's words", ({ from, title, added, parts }) => {
    const notice = consentNotice(from);
    expect(notice.title).toBe(title);
    // Every sentence naming a field a later version added is in the notice as the consent says it, and so is each new part.
    const since = Object.entries(NAMED).filter(([, fields]) => fields.some((field: string) => (from < 2 && ADDED_IN[2](field)) || (from < 3 && ADDED_IN[3](field))));
    expect(since.length).toBe(added);
    expect(since.filter(([words]) => !notice.message.includes(words)).map(([words]) => words)).toEqual([]);
    const said = parts.map((label) => `${label}: ${CONSENT_PARTS.find((part) => part.label === label)?.text ?? ""}`);
    expect(notice.message.endsWith(said.join("\n\n"))).toBe(true);
    // The lead says what the assistant can change only in the consent's own sentence, and claims nothing beyond it.
    const lead = notice.message.slice(0, notice.message.length - said.join("\n\n").length);
    expect(lead).toContain(`Ändern kann er ${CHANGES}.`);
    expect(`${notice.title} ${lead.replace(`Ändern kann er ${CHANGES}.`, "")}`).not.toMatch(/änder(n|t|st)\b/i);
  });
});
