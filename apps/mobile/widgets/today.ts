/**
 * Props of the small ("Nächste Frist") and medium ("Heute") widgets at one moment. Like `week.ts`, a pure function of the
 * snapshot, the moment, the colours and the widgets' sizes (their texts are set for them, `fit.ts`), so the app computes a whole
 * timeline ahead (midnights, session ends, deadlines) and the widget only draws.
 */
import {
  addDays,
  planWeek,
  type BerlinTime,
  type IsoDate,
  type WidgetSession,
  type WidgetSnapshot,
} from "@studium-autopilot/core";
import { nameForms, nameHead, roomForm, roomForms } from "../src/ui/charts/pure";
import { COURSE_KIND_LABEL, joinParts, shortDate, SHRINK, textWidth, timeRange, unofficialLabel } from "../src/ui/text";
import { moduleSwatch } from "./colours";
import { dueItems } from "./due";
import {
  FIT_LAYOUT,
  fitsLine,
  lockHeadRoom,
  rowWidth,
  smallTitleRoom,
  tileTitleRoom,
  timeWidth,
  todayRows,
} from "./fit";
import type { NextProps, SessionRow, SwatchKey, TodayProps, WidgetColours } from "./props";
import { SMALLEST_SIZES, type WidgetSizes } from "./size";

const LOOK_AHEAD_DAYS = 7;

const lockFit = (sizes: WidgetSizes) => ({
  head: lockHeadRoom(sizes.lock),
  headSizes: FIT_LAYOUT.lock.sizes,
  inline: sizes.inline,
});

export function nextProps(
  snapshot: WidgetSnapshot,
  at: BerlinTime,
  colours: WidgetColours,
  sizes: WidgetSizes = SMALLEST_SIZES,
): NextProps {
  const fit = {
    title: (note: boolean) => smallTitleRoom(sizes.small, note),
    sizes: FIT_LAYOUT.small.sizes,
    ...lockFit(sizes),
  };
  return {
    colours,
    items: dueItems(snapshot, at, ["deadline", "exam", "interimTest"], 1, fit),
    empty: "Keine Fristen und Prüfungen",
  };
}

/** Cancelled because of a break or a day off: shown quietly and never a reason to show a day. */
export const quietlyCancelled = (session: WidgetSession) =>
  session.cancelReason === "break" || session.cancelReason === "dayOff";

export function sessionsOn(snapshot: WidgetSnapshot, date: IsoDate): WidgetSession[] {
  return snapshot.weeks
    .flatMap((week) => week.sessions)
    .filter((session) => session.date === date && !session.placeholder)
    .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
}

export function sessionSwatch(session: WidgetSession): SwatchKey {
  if (session.exception) return "exception";
  if (quietlyCancelled(session)) return "quiet";
  return moduleSwatch(session.colour, session.kind !== "lecture");
}

/**
 * A row, `width` points wide: the time with the room beside it, written as the week widget writes rooms ("HS 21"; the building
 * too where it fits), then the module and kind on a line of their own, the name in a shorter form where the whole doesn't fit.
 * Behind name and kind, the room was cut to "Kupferba…" (simulator, 23.11.). Where no form of the room fits beside the time
 * (an iPhone SE's "Raum 0.012", an iPad mini's "Audimax", a 320 pt phone's "HS 21"), it leads the name's line instead, whole:
 * cut beside the time it read "Raum 0…", "H…" (review 23.11.). It leads only where the name or the code still follows it: the
 * central data's "Fakultätssitzungsraum (WiWi Naukler) und 6 weitere Räume" left no room for either on any widget and stood
 * alone, the module gone (review 23.11.). Such a room stays beside the time in its shortest form, cut with "…" only where even
 * that is too wide, as before.
 */
function sessionRow(session: WidgetSession, width: number, index: number): SessionRow {
  const kind = COURSE_KIND_LABEL[session.kind];
  const cancelled = session.cancelReason !== null;
  const time = timeRange(session.startMinute, session.endMinute);
  // A line may shrink a little, unseen beside its neighbours, as the week's do (`SHRINK`).
  const fits = (text: string, room: number) => fitsLine(text, room / SHRINK, "regular", 12);
  // What the line has left beside the time, for the room at 12 pt.
  const space = width - timeWidth(time) - FIT_LAYOUT.row.detailGap;
  // The chat's word with "inoffiziell" in words, as a widget has no ⓘ to tap; behind "inoffiziell: " a room in its shortest form, as the week's narrow boxes write it.
  const note = cancelled ? "Fällt aus" : unofficialLabel(session.unofficial, (room) => roomForm(room, "number"));
  // The forms of the room, longest first: "Kupferbau, HS 21", "HS 21"; "Brechtbau, Raum 037", "Brechtbau 037", "Raum 037".
  const rooms = !note && session.room ? roomForms(session.room, "short") : [];
  const beside = rooms.find((form) => fits(form, space));
  const shortest = rooms.reduce((a, b) => (textWidth(b, "regular") < textWidth(a, "regular") ? b : a), rooms[0] ?? "");
  // The module as the week names it, in its shorter forms, then its first whole words, then its code; without one the kind
  // alone, never the course's own title.
  const name = session.moduleName;
  // What the kind takes after a name: " · Vorlesung".
  const after = name ? textWidth(joinParts(name, kind), "regular") - textWidth(name, "regular") : 0;
  const head = name ? nameHead(name, width - after, "regular", 1).join(" ") : "";
  const forms = (heads: string[]) =>
    [...(name ? nameForms(name) : []), ...heads, session.moduleCode].filter((form): form is string => Boolean(form));
  const names = forms([head]).map((form) => joinParts(form, kind));
  // A room ahead of the name: the longest name, with its kind or without ("HS 21 · Global Strategy" on an iPad mini), its first
  // words for what the shortest room leaves ("Raum 037 · Global"), its code, each with the longest room that fits. With a module,
  // never the room alone ("HS Mineralogie/LMB H102" on an iPhone SE left no module); without one, the kind, then the room alone.
  const ahead = textWidth(joinParts(shortest, name ?? ""), "regular") - textWidth(name ?? "", "regular");
  const roomHead = name && beside === undefined ? nameHead(name, width - ahead, "regular", 1).join(" ") : "";
  const behind =
    names.length > 0 ? forms([head, roomHead]).flatMap((form) => [joinParts(form, kind), form]) : [kind, ""];
  const led =
    beside === undefined
      ? behind.flatMap((title) => rooms.map((room) => joinParts(room, title))).find((title) => fits(title, width))
      : undefined;
  return {
    // Two groups of one module at one time are two rows: the place in the list keeps their keys apart.
    key: `${session.date}-${session.startMinute}-${session.endMinute}-${session.moduleCode ?? session.kind}-${index}`,
    swatch: sessionSwatch(session),
    time,
    title: led ?? names.find((title) => fits(title, width)) ?? names[0] ?? kind,
    detail: note ?? beside ?? (led ? "" : shortest),
    flagged: session.exception,
    struck: cancelled,
  };
}

/** After a heading or a day whose sessions are only Alma's (`WidgetSnapshot.onlyAlma`). */
export const ALMA_ONLY = " laut Alma";

/** One sentence for a week without sessions. */
export function emptyWeekText(
  empty: WidgetSnapshot["weeks"][number]["empty"],
  today: IsoDate,
  onlyAlma = false,
): string {
  switch (empty?.kind) {
    case "break":
      return (
        empty.break.name ??
        (empty.break.kind === "christmas"
          ? "Weihnachtspause"
          : empty.break.kind === "whitsun"
            ? "Pfingstpause"
            : "vorlesungsfrei")
      );
    case "beforeLectures":
      return `Vorlesungen ab ${shortDate(empty.lectureStart, today)}`;
    case "lectureFree":
      return "vorlesungsfrei";
    case "elsewhere":
      return `Stundenplan: ${empty.portal}`;
    default:
      return `Keine Lehrveranstaltungen${onlyAlma ? ALMA_ONLY : ""}`;
  }
}

/**
 * Today's sessions that haven't ended; once the day is over (or on a free day) the next day with teaching within a week,
 * headed "Morgen" or its date.
 */
export function todayProps(
  snapshot: WidgetSnapshot,
  at: BerlinTime,
  colours: WidgetColours,
  sizes: WidgetSizes = SMALLEST_SIZES,
): TodayProps {
  let heading = "Heute";
  let list = sessionsOn(snapshot, at.date).filter((s) => s.endMinute > at.minute);
  if (list.every(quietlyCancelled)) {
    list = [];
    for (let offset = 1; offset <= LOOK_AHEAD_DAYS; offset++) {
      const date = addDays(at.date, offset);
      const day = sessionsOn(snapshot, date);
      if (day.length > 0 && !day.every(quietlyCancelled)) {
        heading = offset === 1 ? "Morgen" : shortDate(date, at.date);
        list = day;
        break;
      }
    }
  }
  const week = snapshot.weeks.find((w) => w.monday === planWeek(at.date).monday);
  const { rows, gap } = todayRows(sizes.medium);
  const hidden = list.length - rows;
  return {
    colours,
    heading: `${heading}${snapshot.onlyAlma ? ALMA_ONLY : ""}`,
    sessions: list.slice(0, rows).map((session, index) => sessionRow(session, rowWidth(sizes.medium), index)),
    rowGap: gap,
    more: hidden > 0 ? `+ ${hidden} weitere` : "",
    empty: emptyWeekText(week?.empty ?? null, at.date, snapshot.onlyAlma),
    deadline: dueItems(snapshot, at, ["deadline"], 1, {
      title: (note) => tileTitleRoom(sizes.medium, note),
      sizes: FIT_LAYOUT.tile.sizes,
      ...lockFit(sizes),
    }),
    noDeadline: "Keine Fristen",
  };
}
