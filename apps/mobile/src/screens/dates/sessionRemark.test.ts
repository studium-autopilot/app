import type { CourseSeries, Session } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { laterRemark, sessionWords } from "./sessionRemark";

const series = (note?: string): CourseSeries => ({
  id: "alma:x",
  source: "alma",
  moduleCode: "X100",
  kind: "lecture",
  title: "Beispielökonomik",
  semester: "WS 2026/27",
  ...(note ? { note } : {}),
});
const session = (remark?: string): Session => ({
  seriesId: "alma:x",
  date: "2026-11-30",
  startMinute: 615,
  endMinute: 705,
  online: false,
  status: "normal",
  ...(remark ? { remark } : {}),
});

describe("Alma's words in the session sheet", () => {
  it("shows the course's note and the date's remark each where they differ", () => {
    expect(sessionWords(series("Übungsteil zur Vorlesung"), session("Nachholtermin"), "Hörsaal 1")).toEqual({ note: "Übungsteil zur Vorlesung", remark: "Nachholtermin" });
    expect(sessionWords(series("Übungsteil zur Vorlesung"), session(), null)).toEqual({ note: "Übungsteil zur Vorlesung", remark: null });
    expect(sessionWords(series(), session("online"), "Hörsaal 1")).toEqual({ note: null, remark: "online" });
  });

  it("shows the same text from the Alma feed and the central data once, in the card", () => {
    expect(sessionWords(series("Übung im  Hörsaal"), session("übung im Hörsaal"), null)).toEqual({ note: null, remark: "übung im Hörsaal" });
  });

  it("leaves out a remark that only repeats the place, and the note it equals with it", () => {
    expect(sessionWords(series("Online"), session("online"), "online")).toEqual({ note: null, remark: null });
  });

  it("names a later session's remark only where it differs from the open session's", () => {
    expect(laterRemark(session("online"), session("online"))).toBeNull();
    expect(laterRemark(session("Klausur"), session("online"))).toBe("Klausur");
    expect(laterRemark(session("Klausur"), session())).toBe("Klausur");
    expect(laterRemark(session(), session("online"))).toBeNull();
  });
});
