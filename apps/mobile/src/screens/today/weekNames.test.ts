import { bundledCatalog, PROGRAMMES, type GridItem, type WeekGrid } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { nameForms } from "../../ui/boxLines";
import { moreLine, parallelLayout } from "../../ui/parallelLines";
import { gridBoxContent, parallelEntries, roomStyleFor } from "../../ui/weekBoxes";
import { drawnBox, place } from "../../ui/weekPlacement";
import { moduleShort } from "../model/moduleNames";
import { cleanBreaks, DEVICES, gridOf, PHONES, scaleOf, SHAPES, tutorialLines, whole, type Device } from "./testing/weekDevices";

/** Every module of a programme by the name the week gives it (`moduleShort`). */
const modules = (programme: string) => bundledCatalog(programme).modules.map((module) => ({ code: module.code, name: moduleShort(bundledCatalog(programme), module.code) }));

/** For every box `shape` gives at `device`, what it shows of the module's name, the box as tall as the app's scale makes it. */
function shown(device: Device, shape: (typeof SHAPES)[number], code: string, name: string): string[][] {
  const { named, axis, column } = gridOf(device);
  const nameOf = (item: GridItem) => (item.moduleCode === code ? name : "Mathe");
  const items = shape.items(code);
  const week = { startMinute: 480, endMinute: 1080, items } as unknown as WeekGrid;
  const style = roomStyleFor(column);
  return place(week, column, scaleOf(device, week, nameOf), axis).flatMap((drawn): string[][] => {
    const { width, height } = drawnBox(drawn);
    if (drawn.kind === "one") {
      if (drawn.box.item.moduleCode !== code) return [];
      const content = gridBoxContent(drawn.box.item, name, null, width, height, named, style);
      // The code alone where no whole word of the name fits (`lastCode`), without its programme's prefix where the whole is too wide.
      if (content.code && !content.head && !content.name.length) return [[`${CODE}${content.shortCode ?? code}`]];
      return [[...(content.head ? [content.head] : []), ...content.name]];
    }
    const entries = parallelEntries(drawn.boxes.map((b) => b.item), nameOf, named);
    const { groups } = parallelLayout(entries, width, height, style);
    const mine = groups.filter((group) => entries[group.members[0] ?? 0]?.name === name).map((group) => [...(group.content.head ? [group.content.head] : []), ...group.content.name]);
    // Counted into "+n": the list a tap opens names it.
    return mine.length || !moreLine(groups, entries.length, width) ? mine : [[MORE]];
  });
}

/** A module the shared box counts into "+n". */
const MORE = "+n";
/** Marks a box that says its module's code alone. */
const CODE = "code:";

/**
 * A 45-minute box (one time scale: it grows no hour) names its module whole where its lines hold it, else by its first whole
 * words ("Global" for "Global Strategy" in an iPhone's one line), else by its code ("B180"): never by half a word, a single line
 * ending in "-" ("Jahresab-", review 17.11.).
 */
const shortBox = (shape: (typeof SHAPES)[number], lines: readonly string[], name: string) =>
  shape.name === "tutorial 45 min" && lines.length > 0 && (startsName(lines, name) || (lines.length === 1 && lines[0]!.startsWith(CODE)));

/** A single line ending in a hyphen: half a word, which no box shows. */
const fragment = (lines: readonly string[]) => lines.length === 1 && lines[0]!.endsWith("-");

/**
 * Where a module may go into "+n": on an iPhone, a course of another module that begins later, its name three lines or more,
 * beside an Übung. Box and start need more than half again an hour, and one rare box grows no hour of the week (review 17.11.).
 */
const intoMore = (device: Device, shape: (typeof SHAPES)[number], lines: readonly string[]) => lines[0] === MORE && shape.name === "later course beside an Übung" && device.width < 700;

/**
 * The modules the week names by a short name (`moduleShort`): the source's ("Mathe") and those that make a long title fit a box
 * (`shortNames`, Philip 17.11.: "Banking & Fin. III", not "Banking"), in every programme.
 */
const shortNamed = PROGRAMMES.flatMap(({ id }) => bundledCatalog(id).modules.filter((module) => module.short).map((module) => ({ code: module.code, name: module.short ?? module.code })));
describe("every week box names its module, no legend (Philip, 16.11.)", () => {
  it("names every module with a short name whole, in every box of an hour or more on every device (the demo's week among them)", () => {
    expect(shortNamed.length).toBeGreaterThan(10);
    const missing: string[] = [];
    for (const device of DEVICES) {
      for (const shape of SHAPES) {
        for (const { code, name } of shortNamed) {
          const boxes = shown(device, shape, code, name);
          // A 45-minute box grows no hour (one time scale): it names the module whole where its lines hold it ("Mathe", "Mikro
          // II"; two lines of 14 pt: "Jahres-", "abschluss" in the demo's week), else by its first whole words or its code.
          const ok = (lines: readonly string[]) => !fragment(lines) && (whole(lines, name) || shortBox(shape, lines, name) || intoMore(device, shape, lines));
          if (!boxes.length || boxes.some((lines) => !ok(lines))) missing.push(`${device.name}, ${shape.name}: ${code} ${name} → ${JSON.stringify(boxes)}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("names every module of every programme, a title too long for the box by its first whole words, else by its code, never by half a word", () => {
    const missing: string[] = [];
    const codes = new Set<string>();
    const empty = new Set<string>();
    let cut = 0;
    let all = 0;
    for (const device of DEVICES) {
      for (const shape of SHAPES) {
        for (const { id } of PROGRAMMES) {
          for (const { code, name } of modules(id)) {
            for (const lines of shown(device, shape, code, name)) {
              all++;
              if (fragment(lines)) missing.push(`${device.name}, ${shape.name}: ${code} ${name} → ${JSON.stringify(lines)} (half a word)`);
              if (whole(lines, name)) continue;
              cut++;
              if (shortBox(shape, lines, name) || startsName(lines, name)) continue;
              const said = `${device.name}, ${shape.name}: ${code} ${name}`;
              // Not even the first word fits: in a box of an hour or more its code; a 45-minute box names nothing only where not
              // even its short code fits ("QDS-FO10" on an iPhone SE says "FO10").
              if (lines.length === 1 && lines[0] === `${CODE}${code}`) codes.add(code);
              else if (!lines.length && shape.name === "tutorial 45 min") empty.add(code);
              // A shared box puts a module into "+n" where not even its first word fits three lines (a later course beside an
              // Übung, or a long one-word title: "Unternehmensbesteuerung" in an iPhone SE's column); before, it showed half a word.
              else if (lines[0] !== MORE || !(phone(device) || shape.name === "later course beside an Übung")) missing.push(`${said} → ${JSON.stringify(lines)}`);
            }
          }
        }
      }
    }
    expect(missing).toEqual([]);
    // No box of an hour or more says a code alone: five long titles did in an iPhone's 90 minutes at the base hour ("Die" alone
    // for "Die Internationalisierung …", "Wirtschaftsgeschichte" in four pieces) until they got short names (17.11.).
    expect([...codes].sort()).toEqual([]);
    // Three codes were too wide for an iPhone SE's 45-minute box and left it naming nothing (review 17.11.); now none.
    expect([...empty].sort()).toEqual([]);
    // What is left shows its first words: 45-minute boxes at the base hour (one line), boxes shared on an iPhone (three lines
    // a name) and iPad landscape, whose hours share the card and grow no further: 24 % before the short names, 5.9 % after
    // (17.11.).
    expect(cut / all).toBeLessThan(0.07);
  });

  it("names every module of every programme whole in a 45-minute box of the demo week's hour on every iPhone (Philip, 17.11.)", () => {
    // Two lines of 14 pt, about 59 pt each on the narrowest: "Banking & Fin. VII", "Marketing Mgmt. 3", not "Banking" or
    // "Aspects" (Philip, 17.11.: a box names its module readably, not by the title's first words); no piece of two letters
    // ("Wirt.-Ge- / schichte").
    const read = (name: string) => (device: Device) => {
      const lines = tutorialLines(device, name);
      return whole(lines, name) && cleanBreaks(lines, name);
    };
    const cut = PROGRAMMES.flatMap(({ id }) =>
      modules(id).flatMap(({ code, name }) => PHONES.filter((device) => !read(name)(device)).map((device) => `${id} ${device.name}: ${code} ${name}`)),
    );
    expect(cut).toEqual([]);
  });

  it("names a module whose code is too wide for an iPhone SE's 45-minute box by its code without the programme's prefix (review 17.11.: the box named nothing)", () => {
    const tutorial = SHAPES.find((shape) => shape.name === "tutorial 45 min")!;
    const qds = PROGRAMMES.find(({ id }) => modules(id).some((module) => module.code === "QDS-EC1a"))!;
    const nameOf = (code: string) => modules(qds.id).find((module) => module.code === code)!.name;
    // On every iPhone (the SE, the 16 and the 18 Pro alike: none holds "QDS-EC1a" in one line), at the base hour, whose
    // 45-minute box has one line: "Econometrics I" fits none of it. (QDS-FO10's "Connect. Threads" says "Connect." there.)
    for (const device of PHONES) {
      const said = Object.fromEntries(["QDS-EC1a", "QDS-EC1b"].map((code) => [code, shown(device, tutorial, code, nameOf(code))]));
      expect(said, device.name).toEqual({ "QDS-EC1a": [[`${CODE}EC1a`]], "QDS-EC1b": [[`${CODE}EC1b`]] });
    }
  });
});

/** The lines are the first whole words of the name's shortest form, whatever the line breaks and syllable hyphens. */
function startsName(lines: readonly string[], name: string): boolean {
  const letters = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, "");
  const read = letters(lines.join(""));
  const words = (nameForms(name).at(-1) ?? name).split(" ");
  return Boolean(read) && words.some((_, i) => letters(words.slice(0, i + 1).join("")) === read);
}

/** Boxes on `device` carry names, not codes (an iPhone). */
const phone = (device: Device) => device.width < 700;
