import { describe, expect, it } from "vitest";
import { ON_FIELD } from "../../../ui/tokens";
import { dayOf } from "./day";
import { doorOf, doorShort } from "./door";
import { nameForms } from "./nameForms";
import { CHANGES, dayStates, inputAt, opened } from "./testing/dayStates";

const TUESDAY = "2026-11-17";
const states = dayStates();
const state = (name: string) => {
  const day = states[name];
  if (!day) throw new Error(`no state "${name}"`);
  return day;
};

describe("what is next", () => {
  it("counts the minutes of a class that runs, and keeps what is over in the drawn day", () => {
    const day = state("a class runs, everything is new");
    expect(day.moment).toBe("running");
    expect(day.big).toEqual({ before: "noch", value: "60", unit: "Min.", after: "bis 12:00" });
    expect(day.lead).toMatchObject({
      name: "Mathe",
      state: "Raum geändert",
      door: { number: "25" },
      before: { number: "10" },
    });
    expect(day.blocks.map((block) => block.name)).toContain("Jahresabschluss");
    expect(day.later.map((block) => block.name)).toEqual(["Mikro II", "Mikro II", "Mathe"]);
  });

  it("gives every later class its room, without the week", () => {
    const [micro] = state("a class runs, everything is new").later;
    expect(micro).toMatchObject({ place: "Brechtbau, Raum 037", door: { label: "Raum", number: "037" } });
  });

  it("says 'je nach Gruppe' on a cancelled class too while the student's group isn't known", () => {
    const day = state("the student's group isn't known");
    const off = day.later.find((block) => block.off) ?? day.blocks.find((block) => block.off && block.start === 855);
    expect(off).toMatchObject({ off: true, unsure: true, state: "fällt aus" });
    expect(off?.spoken.replaceAll("\u00a0", " ")).toContain("je nach Gruppe");
  });

  it("names tomorrow by its hour and a day within the week by its weekday", () => {
    expect(state("the evening before").big).toMatchObject({ before: "morgen", value: "10:00" });
    const friday = dayOf(inputAt("2026-11-17", 20 * 60));
    expect(friday.moment).toBe("soon");
    expect(friday.big).toMatchObject({ before: "Donnerstag", value: "08:00", after: "in 2 Tagen" });
  });

  it("puts an exam of today before the classes and doesn't repeat it as the next one", () => {
    const day = state("an exam today");
    expect(day.lead).toMatchObject({ exam: true, start: 720 });
    expect(day.big).toMatchObject({ before: "in", value: "4:00", unit: "Std." });
    expect(day.exam).toBeNull();
    expect(day.noExam).toBeNull();
  });
});

describe("the break", () => {
  const day = state("the Christmas break");

  it("counts the days to the first class, by its date, and lists no class of that day as the coming ones", () => {
    expect(day.moment).toBe("far");
    expect(day.pause).toBe("Weihnachtspause");
    expect(day.big).toEqual({ before: "noch", value: "14", unit: "Tage", after: "bis Do 07.01." });
    expect(day.lead?.name).toBe("Mathe");
  });

  it("has every day from today to that class, free ones marked", () => {
    expect(day.horizon).toHaveLength(15);
    expect(day.horizon[0]).toMatchObject({ date: "2026-12-24", free: true, back: false });
    expect(day.horizon.at(-1)).toMatchObject({ date: "2027-01-07", back: true, classes: [ON_FIELD.amber] });
    expect(day.weeks).toEqual([]);
  });

  it("names a change weeks away by its date, one of this week by its weekday", () => {
    const words = (today: string) =>
      dayOf(inputAt(today, 600, { changes: CHANGES })).news.map((item) => [item.when, item.name, item.word, item.more]);
    expect(words("2026-12-24")).toContainEqual(["Do 07.01.", "Mikro II", "fällt aus", null]);
    expect(words("2026-11-16")).toEqual([
      ["morgen", "Jahresabschluss", "fällt aus", null],
      ["Mi", "Mathe", "Raum geändert", "+ 1 Termin"],
      ["Do 07.01.", "Mikro II", "fällt aus", null],
    ]);
  });

  it("goes by weeks where the days would be too many", () => {
    const long = state("between two semesters");
    expect(long.horizon).toEqual([]);
    expect(long.weeks[0]?.monday).toBe("2026-08-17");
    expect(long.weeks.at(-1)).toMatchObject({ monday: "2026-11-16", back: true });
    expect(long.pause).toBe("Vorlesungsfrei");
  });
});

describe("what waits", () => {
  it("counts every change it lists, and those of ILIAS", () => {
    const day = state("a class runs, everything is new");
    expect(day.news).toHaveLength(3);
    expect(day.changes).toMatchObject({ count: 5, ilias: 2 });
    expect(state("nothing new, nothing due").changes).toBeNull();
  });

  it("has a registration that closes soon with its days", () => {
    const [due] = state("the registration closes soon").registrations;
    expect(due).toMatchObject({ days: 4, left: "noch 4 Tage" });
    due?.open();
    expect(opened.at(-1)).toBe("registration");
  });

  it("says what isn't loaded, and what the calendar says once it is", () => {
    expect(state("before the first data").empty?.title).toBe("Noch nicht geladen");
    expect(state("before the first data").noDeadline.value).toBe("Noch nicht geladen");
    expect(state("loaded, but nothing ahead").empty?.title).toBe("Keine Lehrveranstaltungen");
    expect(state("loaded, but nothing ahead").noExam?.value).toBe("Termin folgt");
  });

  it("leads to the login only where nothing else is ahead", () => {
    const { login } = state("a new student without a login");
    expect(login?.button).toBe("Uni-Login eintragen");
    expect(dayOf(inputAt(TUESDAY, 600, { login })).login).toBeNull();
  });

  it("has no exam and no plan for a programme the app doesn't have, but the cards", () => {
    const day = state("a programme without a plan");
    expect([day.exam, day.noExam, day.learn]).toEqual([null, null, null]);
    expect(day.cards.count).toBe(13);
  });
});

describe("a room and a name in little space", () => {
  it("splits a room as its door says it", () => {
    expect(doorOf("Kupferbau, Hörsaal 21")).toEqual({ building: "Kupferbau", label: "Hörsaal", number: "21" });
    expect(doorOf("online")).toEqual({ building: null, label: null, number: "online" });
    expect(
      ["Kupferbau, Hörsaal 21", "Brechtbau, Raum 037", "online"].map((room) =>
        doorShort(doorOf(room) ?? { building: null, label: null, number: "" }),
      ),
    ).toEqual(["HS 21", "Raum 037", "online"]);
  });

  it("shortens a name at a syllable, never to a code", () => {
    expect(nameForms("Quant. Methoden").slice(0, 2)).toEqual(["Quant. Methoden", "Quant."]);
    const [, ...short] = nameForms("Jahresabschluss");
    expect(short).toContain("Jahres.");
    expect(short.every((form) => form.endsWith(".") && "Jahresabschluss".startsWith(form.slice(0, -1)))).toBe(true);
  });
});
