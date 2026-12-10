import { addDays, type IsoDate } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { journeyLayout, RING_CLEAR, type Box, type JourneyInput, type JourneyLayout, type JourneyStop } from "./journeyGeometry";
import { STATION_RADIUS } from "./journeyTrack";

/** n semesters from WS 2026/27 on, half a year each. */
function stops(n: number): JourneyStop[] {
  return Array.from({ length: n }, (_, i) => {
    const year = 2026 + Math.floor((i + 1) / 2);
    const winter = i % 2 === 0;
    const start: IsoDate = winter ? `${year}-10-01` : `${year}-04-01`;
    const end: IsoDate = winter ? `${year + 1}-03-31` : `${year}-09-30`;
    const name = winter ? `WS ${String(year).slice(2)}/${String(year + 1).slice(2)}` : `SS ${String(year).slice(2)}`;
    return { start, end, lines: [name, i === 0 ? "0 / 30 ECTS" : i < 4 ? "30 geplant" : "offen"] as const };
  });
}

const MILESTONES = [
  { key: "chooseTrack", date: "2027-10-01", label: "Variante" },
  { key: "orientation", date: "2028-09-30", label: "Orientierung" },
  { key: "studyAbroad", date: "2028-12-30", label: "Ausland" },
  { key: "thesis", date: "2029-04-15", label: "Bachelorarbeit" },
] as const;

function layout(width: number, n: number, scale = 1, overrides: Partial<JourneyInput> = {}): JourneyLayout {
  return journeyLayout({ width, scale, stops: stops(n), goal: ["B.Sc.", "30.09.29"], today: "2026-11-12", milestones: MILESTONES, pin: "Du bist hier", ...overrides });
}

const overlap = (a: Box, b: Box) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
const inside = (box: Box, l: JourneyLayout) => box.left >= 0 && box.top >= 0 && box.left + box.width <= l.width + 0.5 && box.top + box.height <= l.height + 0.5;
const ring = (p: { x: number; y: number }): Box => ({ left: p.x - RING_CLEAR, top: p.y - RING_CLEAR, width: 2 * RING_CLEAR, height: 2 * RING_CLEAR });

/** Everything with a fixed place and every label: nothing covers anything else, nothing leaves the frame. */
function checkClear(l: JourneyLayout, what = "") {
  const boxes: { name: string; box: Box }[] = [
    ...l.stations.flatMap((s, i) => [
      { name: `ring ${i + 1}`, box: ring(s) },
      { name: `label ${i + 1}`, box: s.label },
    ]),
    { name: "goal", box: ring(l.goal) },
    { name: "goal label", box: l.goal.label },
    ...(l.pin ? [{ name: "pill", box: l.pin.pill }] : []),
    ...l.diamonds.flatMap((d) => (d.label ? [{ name: `${d.key} label`, box: d.label }] : [])),
  ];
  for (const { name, box } of boxes) expect(inside(box, l), `${what} ${name} inside`).toBe(true);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i] as { name: string; box: Box };
      const b = boxes[j] as { name: string; box: Box };
      expect(overlap(a.box, b.box), `${what} ${a.name} / ${b.name}`).toBe(false);
    }
  }
}

describe("the Studienreise's path", () => {
  it("winds a phone's path as a snake, one study year per row, the goal after the last station", () => {
    const l = layout(329, 6);
    expect(l.mode).toBe("snake");
    const rows = [...new Set(l.stations.map((s) => Math.round(s.y)))];
    expect(rows).toHaveLength(3);
    // WS left to right, then the turn, SS 28 left of WS 27/28: the second row runs back.
    expect(l.stations[2]?.x).toBeGreaterThan(l.stations[3]?.x ?? 0);
    expect(l.goal.at).toBeGreaterThan(l.stations[5]?.at ?? 0);
    expect(Math.round(l.goal.y)).toBe(rows[2]);
  });

  it.each([4, 6, 7, 8, 10])("lays out %i stations on a phone and on an iPad without anything covered", (n) => {
    for (const width of [329, 361]) for (const scale of [1, 1.2]) checkClear(layout(width, n, scale), `${width} ${scale}`);
    for (const stop of stops(n)) for (const days of [10, 60, 120]) checkClear(layout(329, n, 1, { today: addDays(stop.start, days) }), addDays(stop.start, days));
    for (const width of [560, 760, 1000]) checkClear(layout(width, n), `${width}`);
  });

  it("begins right at its top when nothing sits over the first row, else keeps the room for it (an empty band, 11.11.)", () => {
    // In the third semester the pin and its pill are on the second row: the first row's rings start 2 pt under the top.
    const third = layout(329, 8, 1, { today: "2027-11-12" });
    expect(Math.min(...third.stations.map((s) => s.y - STATION_RADIUS))).toBe(2);
    checkClear(third, "third");
    // In the first the pill stands over the first row, inside the frame.
    const first = layout(329, 8);
    expect(first.pin?.pill.top).toBeGreaterThanOrEqual(0);
    expect(first.stations[0]?.y).toBeGreaterThan(third.stations[0]?.y ?? 0);
  });

  it("grows a row per study year on a phone, and keeps a wave on a wide page", () => {
    const heights = [4, 6, 7, 8, 10].map((n) => layout(329, n).height);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
    expect(layout(329, 7).height).toBe(layout(329, 8).height);
    expect(layout(760, 6).mode).toBe("wave");
    expect(layout(760, 6).height).toBeLessThan(200);
    expect(layout(560, 10).mode).toBe("snake");
  });

  it("puts today between the stations of its semester, the path behind it walked, the rest dotted", () => {
    const l = layout(329, 6, 1, { today: "2027-01-01" });
    const [first, second] = l.stations;
    expect(l.pin?.x).toBeGreaterThan(first?.x ?? 0);
    expect(l.pin?.x).toBeLessThan(second?.x ?? 0);
    expect(l.walked.length).toBeGreaterThan(0);
    expect(layout(329, 6, 1, { today: "2026-10-05" }).walked).toHaveLength(0);
    expect(l.walked[l.walked.length - 1]?.to.x).toBeCloseTo(l.pin?.x ?? 0);
    expect(l.dots.length).toBeGreaterThan(50);
    const later = layout(329, 6, 1, { today: "2028-06-01" });
    expect(later.dots.length).toBeLessThan(l.dots.length);
    expect(later.pin?.y).toBe(later.stations[3]?.y);
  });

  it("moves a milestone on a station's day off the ring, and leaves no label rather than a covered one", () => {
    const l = layout(329, 6);
    const variante = l.diamonds.find((d) => d.key === "chooseTrack");
    const third = l.stations[2];
    expect(Math.hypot((variante?.x ?? 0) - (third?.x ?? 0), (variante?.y ?? 0) - (third?.y ?? 0))).toBeGreaterThan(STATION_RADIUS);
    expect(l.diamonds.filter((d) => d.label).length).toBeGreaterThanOrEqual(3);
    const crowded = layout(329, 6, 1, { milestones: Array.from({ length: 12 }, (_, i) => ({ key: `m${i}`, date: addDays("2027-10-01", i * 3), label: "Bachelorarbeit" })) });
    checkClear(crowded);
    expect(crowded.diamonds.some((d) => d.label === null)).toBe(true);
  });

  it("names every diamond on a phone, also two in today's month (Variante and the Erasmus application): the pill moves aside", () => {
    // The application's month is running: it is still ahead.
    const milestones = [
      { key: "chooseTrack", date: "2027-10-01", label: "Variante" },
      { key: "abroadApplication", date: "2027-11-01", label: "Bewerbung", behind: false },
      { key: "thesisAllocation", date: "2028-06-01", label: "Themenwahl" },
      ...MILESTONES.slice(1),
    ];
    for (const width of [329, 353, 369, 377]) {
      const l = layout(width, 6, 1, { today: "2027-11-11", milestones });
      checkClear(l, String(width));
      expect(l.diamonds.filter((d) => d.label === null).map((d) => d.key), String(width)).toEqual([]);
    }
  });

  it("puts three stations to a row on a phone where their names fit, so the path takes a row less", () => {
    const rows = (l: JourneyLayout) => new Set(l.stations.map((s) => Math.round(s.y))).size;
    expect(rows(layout(362, 6))).toBe(2);
    expect(rows(layout(362, 8))).toBe(3);
    expect(rows(layout(353, 8))).toBe(3);
    expect(layout(362, 6).height).toBeLessThan(layout(329, 6).height - 60);
    expect(rows(layout(329, 6))).toBe(3);
    for (const n of [4, 6, 7, 8, 10]) checkClear(layout(362, n), `362 ${n}`);
  });

  it("never stands the pin on a station's ring: a few days into a semester it waits just past it", () => {
    for (const width of [329, 362, 760]) {
      for (const days of [0, 3, 8, 15]) {
        const l = layout(width, 6, 1, { today: addDays("2027-10-01", days) });
        const pin = l.pin as NonNullable<JourneyLayout["pin"]>;
        for (const s of l.stations) expect(Math.hypot(pin.x - s.x, pin.y - s.y), `${width} ${days}`).toBeGreaterThan(RING_CLEAR + 4);
      }
    }
  });

  it("keeps a wave's names off its path where there is room (Bewerbung lay on the dots, 12.11.)", () => {
    const milestones = [
      { key: "chooseTrack", date: "2026-11-01", label: "Variante" },
      { key: "abroadApplication", date: "2026-12-01", label: "Bewerbung" },
      { key: "thesisAllocation", date: "2027-06-01", label: "Themenwahl" },
      ...MILESTONES.slice(1),
    ];
    for (const width of [760, 1000, 1304]) {
      const l = layout(width, 8, 1, { milestones });
      checkClear(l, String(width));
      const path = [...l.dots, ...l.walked.flatMap((s) => [0, 0.25, 0.5, 0.75, 1].map((k) => ({ x: s.from.x + k * (s.to.x - s.from.x), y: s.from.y + k * (s.to.y - s.from.y) })))];
      for (const d of l.diamonds) {
        const label = d.label;
        expect(label, `${width} ${d.key}`).not.toBeNull();
        if (label) expect(path.filter((p) => overlap(label, { left: p.x - 1.5, top: p.y - 1.5, width: 3, height: 3 })), `${width} ${d.key}`).toEqual([]);
      }
    }
  });

  it("keeps a later row's names with their diamonds, out of the band under the row above, also with larger text (review o2, 6)", () => {
    const first = [
      { key: "chooseTrack", date: "2026-11-12", label: "Variante", behind: true },
      { key: "abroadApplication", date: "2027-11-01", label: "Bewerbung" },
      { key: "thesisAllocation", date: "2028-06-01", label: "Themenwahl" },
      { key: "orientation", date: "2028-09-30", label: "Orientierung" },
      { key: "studyAbroad", date: "2028-12-30", label: "Ausland" },
      { key: "thesis", date: "2029-04-16", label: "Bachelorarbeit" },
    ];
    for (const [width, scale] of [[329, 1], [362, 1], [402, 1], [362, 1.35], [402, 1.6]] as const) {
      const what = `${width} ${scale}`;
      const l = layout(width, 6, scale, { milestones: first });
      checkClear(l, what);
      const rows = [...new Set(l.stations.map((s) => s.y))].sort((a, b) => a - b);
      for (const d of l.diamonds) {
        if (scale === 1) expect(d.label, `${what} ${d.key}`).not.toBeNull();
        if (!d.label) continue;
        const label = d.label;
        // Tight over or under its diamond, or in the lane right over the rings, tied to it by a hairline.
        expect(label.top, `${what} ${d.key}`).toBeGreaterThanOrEqual(d.y - RING_CLEAR - 1 - Math.round(16 * scale) - 0.5);
        expect(label.leader, `${what} ${d.key}`).toBe(label.top + label.height < d.y - 12);
        const row = rows.findIndex((y) => Math.abs(y - d.y) < 1);
        const above = l.stations.filter((s) => row > 0 && Math.abs(s.y - (rows[row - 1] ?? 0)) < 1).map((s) => s.label.top + s.label.height);
        if (above.length) expect(label.top - Math.max(...above), `${what} ${d.key}`).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it("keeps the pin's head for its own name: no diamond's name beside it (review o2, 6)", () => {
    const milestones = [{ key: "abroadApplication", date: "2027-11-20", label: "Bewerbung" }, ...MILESTONES];
    for (const width of [329, 362, 760, 1304]) {
      for (const today of ["2027-11-12", "2026-11-12", "2028-06-10"]) {
        const l = layout(width, 6, 1, { today, milestones });
        const pin = l.pin as NonNullable<JourneyLayout["pin"]>;
        const head = { left: pin.x - 22, top: pin.y - 30, width: 44, height: 32 };
        for (const d of l.diamonds) if (d.label) expect(overlap(d.label, head), `${width} ${today} ${d.key}`).toBe(false);
      }
    }
  });

  it("draws what is done or over behind the pin, inside its own semester, and moves the pin on where it needs the room", () => {
    // The Orientierungsprüfung passed in SS 2027 (its deadline a year later), today in WS 2027/28.
    const passed = [{ key: "orientation", date: "2027-09-30", label: "Orientierung", behind: true }];
    for (const width of [329, 362, 1304]) {
      const l = layout(width, 6, 1, { today: "2027-11-12", milestones: passed });
      const op = l.diamonds[0];
      expect(op?.at, String(width)).toBeLessThan(l.stations[2]?.at ?? 0);
      expect(op?.at, String(width)).toBeGreaterThan(l.stations[1]?.at ?? 0);
      // On the walked path, behind the pin.
      expect(op?.at, String(width)).toBeLessThan(l.pin?.at ?? 0);
      expect(l.walked.length, String(width)).toBeGreaterThan(0);
    }
    // A deadline on a semester's last day stands before the next station, not past it (the Orientierungsprüfung stood in FS 5).
    const open = layout(362, 6, 1, { milestones: [{ key: "orientation", date: "2028-09-30", label: "Orientierung" }] });
    expect(open.diamonds[0]?.at).toBeLessThan(open.stations[4]?.at ?? 0);
    expect(open.diamonds[0]?.at).toBeGreaterThan(open.stations[3]?.at ?? 0);
    // Done in the first weeks: past the first ring, the pin behind it, both in the first semester.
    const early = layout(362, 6, 1, { milestones: [{ key: "chooseTrack", date: "2026-11-12", label: "Variante", behind: true }] });
    const variante = early.diamonds[0];
    expect(variante?.at).toBeGreaterThan(RING_CLEAR);
    expect(early.pin?.at).toBeGreaterThan(variante?.at ?? Infinity);
    expect(early.pin?.x).toBeLessThan(early.stations[1]?.x ?? 0);
    expect(early.walked.length).toBeGreaterThan(0);
    // The pin moves on as little as it can: at most 12 pt past where it stood without the diamond (it stays off the ring).
    const alone = layout(362, 6, 1, { milestones: [] });
    expect((early.pin?.at ?? 0) - (alone.pin?.at ?? 0)).toBeLessThanOrEqual(12);
  });

  it("names each diamond at its own on an iPad's wave: no name over another's, the pill alone at the pin (station 3, review o3)", () => {
    // The third semester: the Orientierungsprüfung and the Variante done in its first days, the Erasmus application running.
    const from2025 = stops(8).map((stop) => ({ ...stop, start: addDays(stop.start, -365), end: addDays(stop.end, -365) }));
    const milestones = [
      { key: "orientation", date: "2026-09-30", label: "Orientierung", behind: true },
      { key: "chooseTrack", date: "2026-10-01", label: "Variante", behind: true },
      { key: "abroadApplication", date: "2026-11-01", label: "Bewerbung", behind: false },
      { key: "thesisAllocation", date: "2027-06-01", label: "Themenwahl" },
      { key: "studyAbroad", date: "2027-12-31", label: "Ausland" },
      { key: "thesis", date: "2028-04-10", label: "Bachelorarbeit" },
    ];
    const reach = (box: Box, p: { x: number; y: number }) =>
      Math.hypot(Math.max(box.left - p.x, 0, p.x - box.left - box.width), Math.max(box.top - p.y, 0, p.y - box.top - box.height));
    for (const width of [1304, 1000, 960]) {
      const l = layout(width, 8, 1, { stops: from2025, today: "2026-11-12", goal: ["B.Sc.", "30.09.29"], milestones });
      checkClear(l, String(width));
      const names = l.diamonds.map((d) => ({ d, box: d.label as Box }));
      for (const { d, box } of names) {
        expect(box, `${width} ${d.key}`).not.toBeNull();
        // Clear of every other diamond, its middle nearer its own.
        const mid = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        for (const o of l.diamonds) {
          if (o === d) continue;
          expect(reach(box, o), `${width} ${d.key} by ${o.key}`).toBeGreaterThanOrEqual(16);
          expect(Math.hypot(mid.x - d.x, mid.y - d.y) + 8, `${width} ${d.key} nearer ${o.key}`).toBeLessThanOrEqual(Math.hypot(mid.x - o.x, mid.y - o.y));
        }
      }
      const texts = [...names.map((n) => ({ name: n.d.key, box: n.box })), { name: "pill", box: l.pin?.pill as Box }, ...l.stations.map((s, i) => ({ name: `station ${i + 1}`, box: s.label }))];
      for (let i = 0; i < texts.length; i++) {
        for (let j = i + 1; j < texts.length; j++) {
          const [a, b] = [texts[i]!, texts[j]!];
          const side = Math.max(a.box.left - b.box.left - b.box.width, b.box.left - a.box.left - a.box.width);
          const gap = Math.max(a.box.top - b.box.top - b.box.height, b.box.top - a.box.top - a.box.height);
          expect(side >= 10 || gap >= 20, `${width} ${a.name} / ${b.name}`).toBe(true);
        }
      }
      // The running application stays near its month: at most two weeks' worth past its place just ahead of the pin.
      const application = l.diamonds.find((d) => d.key === "abroadApplication");
      expect((application?.at ?? 0) - (l.pin?.at ?? 0), String(width)).toBeLessThanOrEqual(26 + 16 + 0.5);
    }
  });

  it("keeps station 3's names side by side, never one under the other, also in iPad portrait (review o4, 13)", () => {
    // As above: the Variante done, the Erasmus application running; a diamond that moves on for its name leaves its old place.
    const from2025 = stops(8).map((stop) => ({ ...stop, start: addDays(stop.start, -365), end: addDays(stop.end, -365) }));
    const milestones = [
      { key: "orientation", date: "2026-09-30", label: "Orientierung", behind: true },
      { key: "chooseTrack", date: "2026-10-01", label: "Variante", behind: true },
      { key: "abroadApplication", date: "2026-11-01", label: "Bewerbung", behind: false },
      { key: "thesisAllocation", date: "2027-06-01", label: "Themenwahl" },
    ];
    for (const width of [1304, 1130, 1000, 960]) {
      const l = layout(width, 8, 1, { stops: from2025, today: "2026-11-13", milestones });
      checkClear(l, String(width));
      const variante = l.diamonds.find((d) => d.key === "chooseTrack")?.label as Box;
      const application = l.diamonds.find((d) => d.key === "abroadApplication")?.label as Box;
      expect(variante && application, String(width)).toBeTruthy();
      // At 960 "Bewerbung" stood 21 pt under "Variante", the two names read as one diamond's two lines.
      const side = Math.max(variante.left - application.left - application.width, application.left - variante.left - variante.width);
      expect(side, String(width)).toBeGreaterThanOrEqual(8);
    }
  });

  it("hides today's marker when asked", () => {
    expect(layout(329, 6, 1, { pin: null }).pin).toBeNull();
  });
});
