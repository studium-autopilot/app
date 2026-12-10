import type { GridItem, WeekGrid } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { moreLine, parallelLayout } from "../../ui/parallelLines";
import { boxFrame, gridBoxContent, parallelEntries, roomStyleFor } from "../../ui/weekBoxes";
import { drawnBox, place, scaleHeight } from "../../ui/weekPlacement";
import { DEVICES, gridOf, IPADS, PHONES, scaleOf, session, SHAPES, type Device } from "./testing/weekDevices";

describe("the demo week's crowded hours (review 17.11.)", () => {
  const names: Record<string, string> = { B180: "Jahresabschluss", B290: "Global Strategy", S100: "Mathe", E210: "Mikro II" };
  const nameOf = (item: GridItem) => names[item.moduleCode ?? ""] ?? item.title;
  const NBSP = new RegExp(String.fromCharCode(0xa0), "g");
  const three = (["B180", "B290", "S100"] as const).map((code, lane) => session({ moduleCode: code, seriesId: code, kind: "exercise", column: 3, lane, lanes: 3 }));

  it("keeps one scale: every hour as tall as Thursday's three names need on an iPhone 18 Pro, less than a quarter more", () => {
    // Three sessions at once: with their rooms they asked eight lines, 80 % more hour, and the boxes beside stood half empty;
    // grown alone, 10–12 stood at 45 pt between hours of 38 (review 17.11.: one time scale, as calendars keep).
    const device = DEVICES[0];
    const scale = scaleOf(device, { startMinute: 480, endMinute: 1080, items: three } as unknown as WeekGrid, nameOf);
    expect(new Set(scale.hours).size).toBe(1);
    expect(scale.hours[0]).toBeGreaterThan(device.hour);
    expect(scale.hours[0]).toBeLessThanOrEqual(device.hour * 1.2);
  });

  it("breaks no name into a piece of under four letters on an iPhone (\"Jahres- / ab- / schluss\", \"Metho- / den\" on an SE, review 17.11.)", () => {
    const long = { "B180": "Jahresabschluss", "S220": "Quant. Methoden" } as Record<string, string>;
    for (const device of PHONES) {
      const { named, axis, column } = gridOf(device);
      for (const [code, name] of Object.entries(long)) {
        const box = session({ moduleCode: code, seriesId: code, column: 0 });
        const week = { startMinute: 480, endMinute: 1080, items: [box] } as unknown as WeekGrid;
        const drawn = place(week, column, scaleOf(device, week, () => name), axis)[0];
        if (drawn?.kind !== "one") throw new Error("no box");
        const content = gridBoxContent(box, name, null, drawn.box.width, drawn.box.height, named, roomStyleFor(column));
        expect(content.name, `${device.name} ${name}`).toEqual(code === "B180" ? ["Jahres-", "abschluss"] : ["Quant.", "Methoden"]);
      }
    }
    // Only an SE's shared box, 50 pt for "abschluss" (59), holds no pieces of four letters: there the name stays whole with a
    // shorter one rather than go into "+n" (nothing else in the box names the module).
    const { named, axis, column } = gridOf(DEVICES[1]);
    const week = { startMinute: 480, endMinute: 1080, items: three } as unknown as WeekGrid;
    const shared = place(week, column, scaleOf(DEVICES[1], week, nameOf), axis)[0]!;
    const { width, height } = drawnBox(shared);
    const names = parallelLayout(parallelEntries(three, nameOf, named), width, height, "number").groups.map((group) => group.content.name);
    expect(names).toEqual([["Jahres-", "ab-", "schluss"], ["Global", "Strategy"], ["Mathe"]]);
  });

  it("heads the later course of Wednesday's Übung by its kind, its start under it (\"Mathe\" again took the lines, review 17.11.)", () => {
    for (const device of [DEVICES[0], IPADS[0]!]) {
      const { named, axis, column } = gridOf(device);
      const week = { startMinute: 480, endMinute: 1080, items: SHAPES[5]!.items("S100") } as unknown as WeekGrid;
      const drawn = place(week, column, scaleOf(device, week, nameOf), axis);
      expect(drawn).toHaveLength(1);
      const { items, width, height } = drawnBox(drawn[0]!);
      const entries = parallelEntries(items, nameOf, named);
      const { groups } = parallelLayout(entries, width, height, roomStyleFor(column));
      const read = groups.map((group) => [group.content.code ? entries[group.members[0]!]?.code : null, group.content.head, ...group.content.name, ...(group.content.note ?? []), ...(group.content.room ?? [])].filter(Boolean).join(" ").replace(NBSP, " "));
      // On an iPhone's two lines the later course shrinks to its start, its dashed bar (review 17.11.).
      expect(read, device.name).toEqual(named ? ["Mathe", "ab 13.01."] : ["S100 Mathe Übung · HS 25", "S100 Tutorium ab 13.01."]);
    }
  });

  it("keeps the hours bounded however long the titles in one shared box (six long titles grew an iPad's week 706 pt past its card)", () => {
    const titles = ["Grundlagen der Wirtschaftsinformatik und des Informationsmanagements", "Einführung in die Volkswirtschaftslehre und Wirtschaftspolitik", "Methoden der empirischen Wirtschafts- und Sozialforschung"];
    const six = Array.from({ length: 6 }, (_, lane) => session({ moduleCode: `X10${lane}`, seriesId: `x${lane}`, title: titles[lane % 3]!, column: 2, lane, lanes: 6 }));
    const week = { startMinute: 480, endMinute: 1080, items: six } as unknown as WeekGrid;
    for (const device of DEVICES) {
      const scale = scaleOf(device, week, (item) => item.title);
      // In landscape the week stays inside its card; elsewhere every hour alike, grown by half at most (`crowdedScale`).
      if ("fill" in device) expect(scaleHeight(scale), device.name).toBeLessThanOrEqual(device.fill * 10);
      else {
        expect(new Set(scale.hours).size, device.name).toBe(1);
        expect(Math.max(...scale.hours), device.name).toBeLessThanOrEqual(Math.ceil(device.hour * 1.5));
      }
      // As many whole names as fit, never a name cut mid-word at its end, and "+n" for the rest.
      const { named, axis, column } = gridOf(device);
      const drawn = place(week, column, scale, axis)[0]!;
      const { width, height } = drawnBox(drawn);
      const { groups } = parallelLayout(parallelEntries(six, (item) => item.title, named), width, height, "number");
      expect(moreLine(groups, six.length, width)?.label, device.name).toBe(`${6 - groups.length} weitere Termine`);
      for (const group of groups) expect(group.content.name.at(-1)?.endsWith("-"), device.name).toBe(false);
    }
  });
});

describe("one 45-minute session grows no hour (review 17.11.)", () => {
  const names: Record<string, string> = { B180: "Jahresabschluss", B290: "Global Strategy", S100: "Mathe", E210: "Mikro II" };
  const nameOf = (item: GridItem) => names[item.moduleCode ?? ""] ?? item.title;
  // The demo's week in short: Thursday's three at once, a lecture on Monday, and a 45-minute tutorial whose name takes two lines.
  const three = (["B180", "B290", "S100"] as const).map((code, lane) => session({ moduleCode: code, seriesId: code, kind: "exercise", column: 3, lane, lanes: 3 }));
  const lecture = session({ moduleCode: "E210", seriesId: "e", column: 0 });
  const tutorial = session({ moduleCode: "B290", seriesId: "t", kind: "tutorial", column: 1, blockStart: 735, blockEnd: 780 });

  it("keeps the iPhone's hours as the week's other boxes set them, every hour alike, and sets its two lines 14 pt apart", () => {
    // It made every hour of an iPhone 18 Pro's week 54 pt instead of 45 ("Global Strategy" in two lines), the SE's 57 + 75.
    for (const device of PHONES) {
      const without = scaleOf(device, { startMinute: 480, endMinute: 1080, items: [...three, lecture] } as unknown as WeekGrid, nameOf);
      const week = { startMinute: 480, endMinute: 1080, items: [...three, lecture, tutorial] } as unknown as WeekGrid;
      const scale = scaleOf(device, week, nameOf);
      expect(scale.hours, device.name).toEqual(without.hours);
      expect(new Set(scale.hours).size, device.name).toBe(1);
      // 45 minutes of the demo week's hour (45 pt on an iPhone 18 Pro, 53 on an SE): two lines of 14 pt, the name whole.
      const { named, axis, column } = gridOf(device);
      const box = place(week, column, scale, axis).find((drawn) => drawn.kind === "one" && drawn.box.item === tutorial);
      if (box?.kind !== "one") throw new Error("no tutorial box");
      const content = gridBoxContent(tutorial, "Global Strategy", null, box.box.width, box.box.height, named, roomStyleFor(column));
      expect(content.name, device.name).toEqual(["Global", "Strategy"]);
      expect(boxFrame(tutorial, box.box.width, named, box.box.height).line, device.name).toBe(14);
    }
  });

  it("names a 45-minute B180 tutorial whole in the demo's week, by its code where its one line holds no whole word, never \"Jahresab-\"", () => {
    // A demo-like week: Thursday's three set the iPhone's hours (45 pt, an SE's 53); without them the hours stay at 38, and the
    // tutorial's 45 minutes are 26.5 pt, one line (review 17.11.: "Jahresab-", "Rech-", "Organisa-" for 87 of 269 modules).
    const b180 = session({ moduleCode: "B180", seriesId: "b180", kind: "tutorial", column: 1, blockStart: 735, blockEnd: 780, room: "Hörsaal 0.02 (VG Wilhelmstraße - SSC (Student Service Center))" });
    const read = (device: Device, items: GridItem[]) => {
      const week = { startMinute: 480, endMinute: 1080, items } as unknown as WeekGrid;
      const { named, axis, column } = gridOf(device);
      const box = place(week, column, scaleOf(device, week, nameOf), axis).find((drawn) => drawn.kind === "one" && drawn.box.item === b180);
      if (box?.kind !== "one") throw new Error("no B180 box");
      const content = gridBoxContent(b180, "Jahresabschluss", null, box.box.width, box.box.height, named, roomStyleFor(column));
      return [...(content.code ? ["B180"] : []), ...(content.head ? [content.head] : []), ...content.name];
    };
    for (const device of PHONES) {
      expect(read(device, [...three, lecture, b180]), device.name).toEqual(["Jahres-", "abschluss"]);
      expect(read(device, [lecture, b180]), device.name).toEqual(["B180"]);
    }
    // An iPad's 45 minutes hold two lines of 14 pt at every hour: the code and the name.
    for (const device of IPADS) expect(read(device, [lecture, b180]).join(" "), device.name).toBe("B180 Jahresabschluss");
  });

  it("alone in its week it leaves the hours at their base, and on an iPad its one line names the module whole", () => {
    for (const device of DEVICES) {
      const week = { startMinute: 480, endMinute: 1080, items: [tutorial] } as unknown as WeekGrid;
      const scale = scaleOf(device, week, nameOf);
      if (!("fill" in device)) expect(scale.hours.every((hour) => hour === device.hour), device.name).toBe(true);
      if (device.width < 700) continue;
      const { named, axis, column } = gridOf(device);
      const drawn = place(week, column, scale, axis)[0];
      if (drawn?.kind !== "one") throw new Error("no box");
      const content = gridBoxContent(tutorial, "Global Strategy", null, drawn.box.width, drawn.box.height, named, roomStyleFor(column));
      expect([content.head ?? content.name.join(" ")], device.name).toEqual(["Global Strategy"]);
    }
  });
});
