import { describe, expect, it } from "vitest";
import { chapterKey, partKey } from "./keys";
import { matchTicks, understoodShares, type TickRecord } from "./ticks";
import type { ChapterList } from "./types";

const list = (chapters: { number: string; title: string; parts?: { number: string; title: string }[] }[], moduleCode = "X100"): ChapterList => ({
  moduleCode,
  semester: "WS 2026/27",
  source: "",
  provisional: false,
  pastExams: null,
  chapters: chapters.map((c) => ({
    key: chapterKey(moduleCode, "WS 2026/27", c.number),
    number: c.number,
    title: c.title,
    pages: null,
    slides: null,
    url: null,
    lectureDate: null,
    interimTestDate: null,
    inPastExams: null,
    parts: (c.parts ?? []).map((p) => ({ key: partKey(moduleCode, "WS 2026/27", c.number, p.number), number: p.number, title: p.title })),
  })),
});

const tick = (number: string, title: string, over: Partial<TickRecord> = {}): TickRecord => ({ moduleCode: "X100", number, title, ...over });

describe("understoodShares", () => {
  it("counts a ticked chapter fully, otherwise its ticked sub-chapters pro rata", () => {
    const l = list([{ number: "1", title: "Grundbegriffe" }, { number: "2", title: "Märkte", parts: [{ number: "2.1", title: "Angebot" }, { number: "2.2", title: "Nachfrage" }] }, { number: "3", title: "Preise" }]);
    const done = new Set([l.chapters[0]!.key, l.chapters[1]!.parts[0]!.key]);
    expect(understoodShares(l, done)).toEqual([1, 0.5, 0]);
  });
});

describe("matchTicks", () => {
  const before = list([{ number: "1", title: "Grundbegriffe" }, { number: "2", title: "Märkte und Preise" }, { number: "3", title: "Kosten" }]);
  const keyed = before.chapters.map((c) => tick(c.number, c.title, { key: c.key }));
  // Keys of an earlier format (number plus a title hash): no current list has them.
  const legacy = before.chapters.map((c, i) => tick(c.number, c.title, { key: `X100:${c.number}:0000000${i}` }));

  it("keeps ticks by key; a corrected title keeps the key", () => {
    const after = list([{ number: "1", title: "Grundbegriffe" }, { number: "2", title: "Märkte & Preise" }, { number: "3", title: "Kosten" }]);
    const r = matchTicks(keyed, after);
    expect(r.lost).toEqual([]);
    expect(r.matched.map((m) => [m.key, m.by])).toEqual(after.chapters.map((c) => [c.key, "key"]));
  });

  it("carries ticks with unknown keys over by title, reports a real retitle as lost, never inherits by number", () => {
    const after = list([{ number: "1", title: "Einführung" }, { number: "2", title: "Grundbegriffe" }, { number: "3", title: "Märkte und Preise" }, { number: "4", title: "Erlöse" }]);
    const r = matchTicks(legacy, after);
    expect(r.matched.map((m) => [m.tick.title, m.key, m.by])).toEqual([
      ["Grundbegriffe", after.chapters[1]!.key, "title"],
      ["Märkte und Preise", after.chapters[2]!.key, "title"],
    ]);
    expect(r.lost.map((t) => t.title)).toEqual(["Kosten"]);
    expect(r.matched.some((m) => m.key === after.chapters[0]!.key || m.key === after.chapters[3]!.key)).toBe(false);
  });

  it("migrates the plugin's title-only ticks; equal titles prefer the same number, parts prefer their parent", () => {
    const l = list([
      { number: "I", title: "Grundlagen", parts: [{ number: "1", title: "Übung" }] },
      { number: "II", title: "Buchhaltung", parts: [{ number: "1", title: "Übung" }, { number: "2", title: "Konten" }] },
      { number: "III", title: "Übung" },
      { number: "IV", title: "Übung" },
    ]);
    const r = matchTicks(
      [tick("IV", "Übung"), tick("1", "Übung", { parent: { number: "II", title: "Buchhaltung" } }), tick("9", "Konten", { parent: { number: "II", title: "Buchhaltung" } }), tick("V", "Gestrichen"), tick("1", "Fremd", { moduleCode: "Y200" })],
      l,
    );
    expect(r.matched.map((m) => m.key)).toEqual([l.chapters[3]!.key, l.chapters[1]!.parts[0]!.key, l.chapters[1]!.parts[1]!.key]);
    expect(r.lost.map((t) => t.title)).toEqual(["Gestrichen"]);
  });

  it("gives each chapter at most one tick", () => {
    const l = list([{ number: "1", title: "Kosten" }]);
    const r = matchTicks([tick("1", "Kosten"), tick("2", "Kosten")], l);
    expect(r.matched).toHaveLength(1);
    expect(r.matched[0]!.tick.number).toBe("1");
    expect(r.lost.map((t) => t.number)).toEqual(["2"]);
  });
});
