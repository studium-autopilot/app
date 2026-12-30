import { publishedCalendar } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import type { FileRow, FolderContents, FolderRow } from "../state/documents";
import { chapterSuggestions } from "./chapterSuggestions";

const TOPICS = ["Spieltheorie", "Oligopol", "Externe Effekte"];
const slides = TOPICS.map((topic, i) => ({ id: `${i + 1}`, title: `${i + 1} ${topic}`, extension: "pdf" }) as FileRow);
const top = { id: "module", moduleCode: "E210" } as FolderRow;
const snapshot = {
  modules: [top],
  coursePages: [],
  folder: (id: string) => (id === top.id ? ({ folders: [], files: slides } as unknown as FolderContents) : null),
};
const view = { study: { calendar: publishedCalendar() }, timetable: { series: [], sessions: [] } };
const deps = { clock: { now: () => Date.UTC(2026, 11, 29, 9) } };
const sourcesOf = async (search: Parameters<typeof chapterSuggestions>[0]["docs"]["search"]) =>
  (await chapterSuggestions({ docs: { snapshot, search }, deps }, view, "E210")).map((s) => s.source);

describe("chapterSuggestions", () => {
  it("keeps a module's proposals when the search index can't be read", async () => {
    const indexed = await sourcesOf({ firstPages: async () => [], pageCount: async () => 20 });
    expect(indexed).toContain("nach Vorlesungswochen");
    const broken = () => Promise.reject(new Error("database disk image is malformed"));
    expect(await sourcesOf({ firstPages: broken, pageCount: broken })).toEqual(indexed);
  });
});
