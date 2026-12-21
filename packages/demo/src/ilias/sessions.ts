/**
 * ILIAS sessions of a weekly course, relative to the shown week: four past weeks, this week and the next. Past and current
 * sessions carry their slides as material; later ones are still empty, as on Ovidius. A session's ref id derives from its
 * date, so a session keeps its id while the window moves on.
 */
import {
  addDays,
  mondayOf,
  publishedCalendar,
  semesterDates,
  toDayNumber,
  type IsoDate,
} from "@studium-autopilot/core";
import { lectureWeek, type DemoDay } from "../dates";
import { slides } from "../documents/files";
import type { CourseNode, FileNode, SessionNode } from "./tree";

export interface WeeklySessions {
  /** A session for every lecture week of the semester instead of the window (the real-size demo, docs/demo.md). */
  wholeSemester?: boolean;
  /** 1–9: keeps ref ids of different courses apart. */
  course: number;
  /** 1 = Monday. */
  weekday: number;
  startMinute: number;
  endMinute: number;
  /** "Sitzung" or "Session". */
  label: string;
  /** Topic per lecture week, from week 1. */
  topics: readonly string[];
  header: string;
  /** Slide pages after the title page. */
  outline: (topic: string) => readonly { heading: string; lines: readonly string[] }[];
}

const PAST_WEEKS = 4;

export function weeklySessions(day: DemoDay, spec: WeeklySessions): SessionNode[] {
  const sessions: SessionNode[] = [];
  // The whole semester: from the first lecture week to the last one that has a topic.
  const current = lectureWeek(addDays(day.week, spec.weekday - 1));
  const [from, to] =
    spec.wholeSemester && current !== null ? [1 - current, spec.topics.length - current] : [-PAST_WEEKS, 1];
  for (let week = from; week <= to; week++) {
    const date: IsoDate = addDays(day.week, week * 7 + spec.weekday - 1);
    const number = lectureWeek(date) ?? week + PAST_WEEKS + 1;
    const topic = spec.topics[(number - 1) % spec.topics.length] ?? "";
    const dayNumber = toDayNumber(date);
    const title = `${spec.label} ${number}: ${topic}`;
    const children: FileNode[] = [];
    if (date <= day.today) {
      children.push({
        kind: "file",
        ref: 80_000_000 + spec.course * 1_000_000 + (dayNumber % 100_000) * 10 + 1,
        title: `Folien ${spec.label} ${number}`,
        file: slides(spec.header, [{ heading: title, lines: [] }, ...spec.outline(topic)]),
        modified: { days: toDayNumber(date) - toDayNumber(day.today), minute: Math.max(spec.startMinute - 95, 0) },
      });
    }
    sessions.push({
      kind: "session",
      ref: 7_000_000 + spec.course * 100_000 + (dayNumber % 100_000),
      date,
      startMinute: spec.startMinute,
      endMinute: spec.endMinute,
      title,
      children,
    });
  }
  return sessions;
}

/**
 * The course page's week plan: one row per lecture week with its Monday, the topic, the exercise sheet in between (linked to the
 * sheets' folder), and from the day after the lecture its recording's link, as S100's real page links TIMMS (11/2026).
 */
export function weekPlan(
  day: DemoDay,
  topics: readonly string[],
  links: { sheets: string; recording: (week: number) => string },
): NonNullable<CourseNode["weekPlan"]> {
  const first = mondayOf(semesterDates(publishedCalendar(), day.semester).lectureStart);
  const german = (date: IsoDate) => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;
  return {
    head: ["Woche", "Datum", "Vorlesung", "Übung", "Video"],
    rows: topics.map((topic, index) => {
      const monday = addDays(first, index * 7);
      const sheet = index > 0 && index < topics.length - 1 ? { text: `Blatt ${index}`, href: links.sheets } : "";
      const recording =
        toDayNumber(monday) < toDayNumber(day.today) ? { text: "Aufzeichnung", href: links.recording(index + 1) } : "";
      return [String(index + 1), german(monday), topic, sheet, recording];
    }),
  };
}
