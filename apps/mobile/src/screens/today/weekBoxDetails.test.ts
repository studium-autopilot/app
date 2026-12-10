import type { GridItem, WeekGrid } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { parallelLayout, parallelNeed } from "../../ui/parallelLines";
import { roomChanged } from "../../ui/exceptionLines";
import { textWidth, UNSEEN } from "../../ui/textWidth";
import { boxFrame, frameText, gridBoxContent, parallelEntries, roomStyleFor, sharedBoxLabel, twinsOf } from "../../ui/weekBoxes";
import { drawnBox, place } from "../../ui/weekPlacement";
import { DEVICES, gridOf, IPADS, PHONES, scaleOf, session, SHAPES } from "./testing/weekDevices";

describe("the grid's room form by device and orientation, never by the week (review 17.11.)", () => {
  it("writes \"HS 21\" on an iPhone and an iPad Air, \"Kupferbau, HS 21\" on an iPad Pro, both ways round", () => {
    // By the columns' width alone (`roomStyleFor(columnWidth)`): picked by what showed most, every room of an iPad Air's week
    // went from "Kupferbau, Hörsaal 21" to "HS 21" when a group was chosen.
    expect(roomStyleFor.length).toBe(1);
    const styles = DEVICES.map((device) => [device.name, roomStyleFor(gridOf(device).column)]);
    expect(styles).toEqual([
      ["iPhone 18 Pro", "number"],
      ["iPhone SE", "number"],
      ["iPhone 16", "number"],
      ["iPad Air 11\" portrait", "number"],
      ["iPad Pro 13\" portrait", "short"],
      ["iPad Air 11\" landscape", "number"],
      ["iPad Pro 13\" landscape", "short"],
      ["iPad Pro 12.9\" landscape", "short"],
    ]);
  });
});

describe("a shared box's name for VoiceOver", () => {
  it("says when a course that begins later starts, as the box does (it read its time and room as this week's, review 17.11.)", () => {
    const [ubung, later] = SHAPES[5]!.items("S100");
    const label = sharedBoxLabel([ubung!, later!], () => "Mathe");
    expect(label).toBe("2 Lehrveranstaltungen: S100 Mathe, Übung, 10:15 bis 11:45, Kupferbau, Hörsaal 25; S100 Mathe, Tutorium, 10:15 bis 11:45, ab 13.01.");
  });
});

describe("a session moved to another time", () => {
  // The edge case's E210 lecture, Tuesday 14:00 → 16:00 and into another room: the iPad Pro's box said "16:00 statt 14:00" and
  // nothing of the room, with three lines to spare.
  const moved = session({ moduleCode: "E210", status: "changed", exception: true, startMinute: 960, endMinute: 1080, blockStart: 960, blockEnd: 1080, room: "Brechtbau, Raum 037" } as Partial<GridItem>);
  const flat = (lines: readonly string[] | null) => (lines ?? []).map((line) => line.replace(/\s/gu, " "));

  it("names its new room after the time where lines are left, in the grid's form", () => {
    const content = gridBoxContent(moved, "Mikro II", { startMinute: 840, room: "Kupferbau, Hörsaal 24" }, 245, 150, false, "short");
    expect(flat(content.note)).toEqual(["16:00 statt 14:00"]);
    expect(flat(content.room)).toEqual(["Brechtbau, Raum 037"]);
  });

  it("keeps the note in the room's place where the room itself is what changed", () => {
    const content = gridBoxContent({ ...moved, startMinute: 840 }, "Mikro II", { startMinute: 840, room: "Kupferbau, Hörsaal 24" }, 245, 150, false, "short");
    expect(flat(content.note).join(" ")).toBe("Brechtbau, Raum 037 statt Kupferbau, HS 24");
    expect(content.room).toBeNull();
  });

  it("draws the room after the time as the change where it isn't the usual room, as usual where it is", () => {
    // E210 into Brechtbau, Raum 037 read "Brechtbau, Raum 037" in grey, as its usual room.
    expect(roomChanged(moved, { startMinute: 840, room: "Kupferbau, Hörsaal 24" })).toBe(true);
    expect(roomChanged(moved, { startMinute: 840, room: "Brechtbau, Raum 037" })).toBe(false);
    expect(roomChanged({ ...moved, cancelReason: "cancelled" }, { startMinute: 840, room: "Kupferbau, Hörsaal 24" })).toBe(false);
  });

  it("shows the room after the time only where it fits at the size the box draws it (\"Raum 037\" ran 44 % past an iPhone's box)", () => {
    // An iPhone's box, 64 pt by 110: six lines of 16 pt hold name, time and room; at 1.35 times the size four, which the
    // name and the time ("16:00", "statt", "14:00") take.
    const usual = { startMinute: 840, room: "Kupferbau, Hörsaal 24" };
    expect(flat(gridBoxContent(moved, "Mikro II", usual, 64, 110, true, "number").room)).toEqual(["Brechtbau", "037"]);
    expect(gridBoxContent(moved, "Mikro II", usual, 64, 110, true, "number", false, 1.35).room).toBeNull();
    // Where lines are left at that size, what it shows fits whole at that size.
    const width = frameText(boxFrame(moved, 64, true, 200), 64);
    for (const scale of [1.35, 1.6]) {
      for (const line of gridBoxContent(moved, "Mikro II", usual, 64, 200, true, "number", false, scale).room ?? []) {
        expect(textWidth(line) * scale).toBeLessThanOrEqual(width / UNSEEN);
      }
    }
  });
});

describe("a shared box writes the chat's room as the grid writes rooms", () => {
  it("says \"HS 21\" for the chat's word on a room on every iPhone and names both modules (\"Kupferbau,\" ran past the box)", () => {
    // The edge case's Tuesday 14:00: E210's Übung beside S100's lecture, which the chat says is in Kupferbau, Hörsaal 21. The shared
    // box wrote "Kupferbau," on a line of its own, past every iPhone's column (fit baseline, ×1, 320–434 pt).
    const ubung = session({ seriesId: "u", moduleCode: "E210", kind: "exercise", lanes: 2, room: "Neue Aula, Hörsaal 10" });
    const lecture = session({ seriesId: "v", moduleCode: "S100", lane: 1, lanes: 2, unofficial: { room: "Kupferbau, Hörsaal 21" } } as Partial<GridItem>);
    const week = { startMinute: 480, endMinute: 1080, items: [ubung, lecture] } as unknown as WeekGrid;
    const nameOf = (item: GridItem) => (item.moduleCode === "E210" ? "Mikro II" : "Mathe");
    for (const device of PHONES) {
      const { named, axis, column } = gridOf(device);
      const drawn = place(week, column, scaleOf(device, week, nameOf), axis);
      expect(drawn.map((one) => one.kind), device.name).toEqual(["many"]);
      const { items, width, height } = drawnBox(drawn[0]!);
      const entries = parallelEntries(items, nameOf, named, roomStyleFor(column));
      expect(entries[1]?.note?.text.replace(/\s/gu, " "), device.name).toMatch(/^HS 21/);
      const { groups } = parallelLayout(entries, width, height, roomStyleFor(column));
      expect(groups.map((group) => group.content.name.join(" ")), device.name).toEqual(["Mikro II", "Mathe"]);
    }
  });
});

describe("a shared box heads a module's second session by its kind (review 17.11.)", () => {
  // Tuesday 8–10 on an iPhone with the B180 tutorial group chosen: the cancelled lecture and the tutorial share a box. It read
  // "Jahres- / ab- / schluss / Fällt aus / Jahres- / ab- / schluss", and an iPhone SE's hours grew by 61 %.
  const lecture = session({ seriesId: "v", cancelReason: "cancelled", exception: true, status: "cancelled", lanes: 2, blockStart: 480, blockEnd: 600 } as Partial<GridItem>);
  const tutorial = session({ seriesId: "t", kind: "tutorial", lane: 1, lanes: 2, blockStart: 495, blockEnd: 585, room: "Hörsaal 0.02 (VG Wilhelmstraße - SSC (Student Service Center))" });
  const week = { startMinute: 480, endMinute: 1080, items: [lecture, tutorial] } as unknown as WeekGrid;
  const nameOf = () => "Jahresabschluss";

  it("says \"Tutorium\" under the cancelled lecture, a line or two where the name took three (an iPhone 18 Pro grows less than a fifth)", () => {
    for (const device of PHONES) {
      const { named, axis, column } = gridOf(device);
      const scale = scaleOf(device, week, nameOf);
      const drawn = place(week, column, scale, axis);
      expect(drawn.map((one) => one.kind), device.name).toEqual(["many"]);
      const { items, width, height } = drawnBox(drawn[0]!);
      const entries = parallelEntries(items, nameOf, named);
      const heads = parallelLayout(entries, width, height, "number").groups.map((group) => group.content.name.join(" ").replace(/- /g, ""));
      expect(heads, device.name).toEqual(["Jahresabschluss", "Tutorium"]);
      // The tutorial adds its kind to what the cancelled lecture asks ("Tutori-", "um" in an iPhone SE's column), not its name.
      expect(parallelNeed(entries, width, "number").must - parallelNeed(entries.slice(0, 1), width, "number").must, device.name).toBeLessThanOrEqual(2 * 16);
      if (device === DEVICES[0]) expect(Math.max(...scale.hours) / device.hour).toBeLessThanOrEqual(1.2);
    }
  });
});

describe("a box beside a box of its own module says its kind (review 17.11.)", () => {
  // Tuesday 8–10 with the B180 tutorial group chosen: the lecture is cancelled, the tutorial beside it takes place. Its box read
  // "Jahresab- / schluss / Hörsaal 0.02", the cancelled lecture's "B180 / Jahresab- / schluss / Fällt aus": the same module twice.
  const lecture = session({ seriesId: "v", cancelReason: "cancelled", exception: true, status: "cancelled", lanes: 2, blockStart: 480, blockEnd: 600 } as Partial<GridItem>);
  const tutorial = session({ seriesId: "t", kind: "tutorial", lane: 1, lanes: 2, blockStart: 495, blockEnd: 585, room: "Hörsaal 0.02 (VG Wilhelmstraße - SSC (Student Service Center))" });
  const week = { startMinute: 480, endMinute: 1080, items: [lecture, tutorial] } as unknown as WeekGrid;

  it("finds the twins: same module, same day, same hour", () => {
    expect([...twinsOf([lecture, tutorial, session({ seriesId: "x", column: 1 })])]).toEqual([lecture, tutorial]);
  });

  it("says its kind on every iPad, in one word (\"Tut\" on one iPad, \"Tutorium\" on the other), and its room where the hours grow", () => {
    for (const device of IPADS) {
      const { named, axis, column } = gridOf(device);
      const twins = twinsOf(week.items);
      const scale = scaleOf(device, week, () => "Jahresabschluss", twins);
      const box = place(week, column, scale, axis).find((drawn) => drawn.kind === "one" && drawn.box.item === tutorial);
      expect(box?.kind, device.name).toBe("one");
      if (box?.kind !== "one") continue;
      const content = gridBoxContent(tutorial, "Jahresabschluss", null, box.box.width, box.box.height, named, "short", true);
      expect(content.kind?.label, device.name).toBe("Tutorium");
      if (!("fill" in device)) expect(content.room, device.name).not.toBeNull();
      expect(new Set(scale.hours).size, device.name).toBe(1);
    }
  });

  it("gives the kind before the room where the lines run out", () => {
    // iPad Pro 13" landscape: 84 pt wide, three lines. "Tutorium" doesn't fit beside "B180": a line of its own, the code goes.
    const content = gridBoxContent(tutorial, "Jahresabschluss", null, 84, 73, false, "short", true);
    expect([content.code, content.kind, ...content.name, content.room]).toEqual([false, { label: "Tutorium", ownLine: true }, "Jahres-", "abschluss", null]);
    // Not beside its twin, the room comes first.
    const alone = gridBoxContent(tutorial, "Jahresabschluss", null, 84, 73, false, "short", false);
    expect([alone.kind, ...alone.name, ...(alone.room ?? [])]).toEqual([null, "Jahres-", "abschluss", `HS${String.fromCharCode(0xa0)}0.02`]);
  });
});
