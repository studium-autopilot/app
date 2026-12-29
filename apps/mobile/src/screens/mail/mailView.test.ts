import type { Contact } from "@studium-autopilot/core";
import type { MailBlock, MailFolderInfo, MailSummary } from "@studium-autopilot/uni";
import { describe, expect, it, vi } from "vitest";
import { knownPeople, suggestions, typedLast, withPerson } from "./mailContacts";
import { byDays } from "./mailDays";
import { folderName, folderOf, furtherFolders, moveTargets } from "./mailFolders";
import { bodyParts } from "./mailQuotes";
import { groupedTime, movedText, peopleLine } from "./mailText";

vi.mock("expo-router", () => ({ router: {}, useFocusEffect: () => undefined }));
vi.mock("react-native", () => ({ Linking: {}, Platform: { OS: "ios" } }));
vi.mock("../../ui", () => ({ showActionSheet: () => undefined }));
vi.mock("../../platform/copyText", () => ({ copyText: async () => true }));
const { claimedHost, targetHost } = await import("./mailLink");

/** Wednesday, 11.11.2026. */
const TODAY = "2026-11-11";
const at = (year: number, month: number, day: number, hour = 9) => Date.UTC(year, month - 1, day, hour);
const mail = (patch: Partial<MailSummary>) =>
  ({ uid: 1, folder: "inbox", from: null, to: [], ...patch }) as MailSummary;

describe("the list's days", () => {
  it("names near days, then weeks, then months, with the year once it is another one", () => {
    const days = [
      at(2026, 11, 11),
      at(2026, 11, 10),
      at(2026, 11, 9),
      at(2026, 11, 8),
      at(2026, 11, 1),
      at(2026, 10, 30),
      at(2025, 12, 1),
    ];
    const groups = byDays(
      days.map((receivedAt, uid) => mail({ uid, receivedAt })),
      TODAY,
    );
    expect(groups.map((group) => group.label)).toEqual([
      "Heute",
      "Gestern",
      "Diese Woche",
      "Letzte Woche",
      "November",
      "Oktober",
      "Dezember 2025",
    ]);
  });

  it("gives a row's time without what the day's label says", () => {
    expect(groupedTime(at(2026, 11, 10), TODAY)).toBe("10:00");
    expect(groupedTime(at(2026, 11, 9), TODAY)).toBe("Mo 09.11.");
    expect(groupedTime(at(2025, 12, 1), TODAY)).toBe("01.12.2025");
  });
});

const FOLDERS: MailFolderInfo[] = [
  { folder: "inbox", path: ["INBOX"] },
  { folder: "sent", path: ["Mail", "sent"] },
  { folder: "drafts", path: ["Mail", "drafts"] },
  { folder: "trash", path: ["Mail", "trash"] },
  { folder: "box:Mail/Verein", path: ["Mail", "Verein"] },
  { folder: "box:Mail/Projekte/Arbeit", path: ["Mail", "Projekte", "Arbeit"] },
];

describe("the folders", () => {
  it("shows the student's names without the server's root", () => {
    expect(folderName("box:Mail/Projekte/Arbeit", FOLDERS)).toBe("Projekte / Arbeit");
    expect(folderName("trash", null)).toBe("Papierkorb");
    expect(furtherFolders(FOLDERS)).toEqual(["box:Mail/Projekte/Arbeit", "box:Mail/Verein", "trash"]);
  });

  it("offers only folders that exist, not the one the mail is in, the trash or what the student wrote", () => {
    expect(moveTargets("box:Mail/Verein", FOLDERS)).toEqual(["inbox", "box:Mail/Projekte/Arbeit"]);
    expect(moveTargets("inbox", null)).toEqual([]);
    // Deleted by mistake, a draft or a sent mail goes back to where it belongs.
    expect(moveTargets("trash", FOLDERS)).toEqual(expect.arrayContaining(["inbox", "drafts", "sent"]));
  });

  it("reads a link's folder and takes Eingang for nonsense", () => {
    expect([folderOf("trash"), folderOf("box:Mail/Verein"), folderOf("toString"), folderOf(undefined)]).toEqual([
      "trash",
      "box:Mail/Verein",
      "inbox",
      "inbox",
    ]);
  });
});

describe("whom a mail may go to", () => {
  const ANNA = { name: "Anna Muster", address: "anna@example.org" };
  const office = {
    name: "Prüfungsamt",
    email: "amt@example.org",
    hours: [],
    people: [{ name: "Tim Amt", email: "tim@example.org" }],
  } as unknown as Contact;
  const people = knownPeople(
    [
      mail({ from: { name: "ILIAS", address: "ilias-noreply@example.org" } }),
      mail({ from: { name: "Ben Beispiel", address: "ben@example.org" } }),
      mail({ folder: "sent", to: [ANNA] }),
      mail({ folder: "sent", to: [{ name: null, address: "ME@example.org" }] }),
    ],
    [office],
    ["me@example.org"],
  );

  it("puts whom the student writes to first, the offices last, and leaves out senders nobody can answer", () => {
    expect(people.map((person) => person.address)).toEqual([
      "anna@example.org",
      "ben@example.org",
      "amt@example.org",
      "tim@example.org",
    ]);
  });

  it("offers by the start of any word, not whom the mail has, and puts the choice in the typed one's place", () => {
    expect(suggestions(people, "mus", []).map((p) => p.address)).toEqual(["anna@example.org"]);
    expect(suggestions(people, "a", [])).toEqual([]);
    expect(suggestions(people, "ann", ["ANNA@example.org"])).toEqual([]);
    expect(typedLast('"Muster, Max" <max@example.org>, an')).toBe("an");
    expect(withPerson("ben@example.org, an", "anna@example.org")).toBe("ben@example.org, anna@example.org, ");
    expect(withPerson("an", "anna@example.org")).toBe("anna@example.org, ");
  });
});

describe("a mail's text", () => {
  const says = (kind: "paragraph" | "quote", text: string): MailBlock =>
    kind === "quote" ? { kind, spans: [{ text }], depth: 1 } : { kind, spans: [{ text }] };

  it("folds the long history under an answer and leaves a short quote where it is", () => {
    const long = says("quote", "Alt ".repeat(100));
    const parts = bodyParts([
      says("paragraph", "Ja."),
      says("quote", "Kommst du?"),
      says("paragraph", "Bis dann."),
      long,
    ]);
    expect(parts.map((part) => [part.quoted, part.blocks.length])).toEqual([
      [false, 3],
      [true, 1],
    ]);
  });

  it("never folds a mail that is nothing but a quote", () => {
    expect(bodyParts([says("quote", "Alt ".repeat(100))])).toMatchObject([{ quoted: false }]);
  });

  it("notices a link whose text names another site than it leads to", () => {
    expect(claimedHost("www.uni-tuebingen.de", "https://login.example.org/uni")).toBe("uni-tuebingen.de");
    expect(claimedHost("https://uni-tuebingen.de/pruefung", "https://alma.uni-tuebingen.de/x")).toBeNull();
    expect(claimedHost("Zur Anmeldung", "https://login.example.org")).toBeNull();
    // What stands before the @ is a user name, however much it looks like the university.
    expect(targetHost("https://uni-tuebingen.de@login.example.org/")).toBe("login.example.org");
    expect(targetHost("https://WWW.uni-tuebingen.de:443/a@b")).toBe("uni-tuebingen.de");
    const forged = [
      "http://192.0.2.7/login",
      "https://login.example.org./",
      "https://my_x.example.org/",
      "https://a.xn--p1ai/",
      "https://uni-tuebingen.de@x@example.org/",
      "https://example.org\\@uni-tuebingen.de/",
      "https:/\\example.org/uni-tuebingen.de",
    ];
    expect(forged.map((href) => claimedHost("www.uni-tuebingen.de", href))).toEqual(
      forged.map(() => "uni-tuebingen.de"),
    );
    // Node's own reading of an address is a browser's.
    for (const href of forged) expect(targetHost(href)).toBe(new URL(href).hostname.replace(/\.$/, ""));
  });
});

describe("the words", () => {
  it("counts what was moved and shortens only a long list of people", () => {
    expect(movedText(1, null)).toBe("In den Papierkorb verschoben.");
    expect(movedText(3, null)).toBe("3 Mails in den Papierkorb verschoben.");
    expect(movedText(1, "Verein")).toBe("Nach „Verein“ verschoben.");
    const people = ["Anna", "Ben", "Cem", "Dana"].map((name) => ({ name, address: `${name}@example.org` }));
    expect(peopleLine(people)).toBe("Anna, Ben und 2 weitere");
    expect(peopleLine(people.slice(0, 3))).toBeNull();
  });
});
