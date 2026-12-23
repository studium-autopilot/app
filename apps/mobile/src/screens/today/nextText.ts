/** "Als Nächstes" on Heute in words: a class or an exam as the lead card says it, and as a row of the rest of the day. */
import type { IsoDate, NextClass, NextItem, ProgrammeCatalog, Session } from "@studium-autopilot/core";
import {
  COURSE_KIND_LABEL,
  distance,
  guessState,
  joinParts,
  keepParts,
  time,
  timeRange,
  unofficialLabel,
  type Tone,
} from "../../ui/text";
import { examPlace } from "../dates/examState";
import { groupLabel } from "../dates/groups";
import { eventTitle } from "../model/events";
import { weekModuleName } from "../model/moduleNames";

export interface NextWords {
  title: string;
  states: { label: string; tone: Tone }[];
  /** In the card: when and where ("heute · 14:15–15:45 · Brechtbau, Raum 037", "läuft bis 15:45 · …"). */
  lead: string;
  /** In a row whose block shows the start: until when and where ("bis 15:45 · Brechtbau, Raum 037"). */
  row: string;
  /** What the cohort's chat says of it, bound to the value it changes. */
  chat: string | null;
}

/** What the course changed this time, as Änderungen words it. */
function changed({ status, usual, room, startMinute, endMinute }: Session): { room: boolean; time: boolean } {
  if (status !== "changed" || !usual) return { room: false, time: false };
  return {
    room: usual.room !== undefined && usual.room !== room,
    time: usual.startMinute !== startMinute || usual.endMinute !== endMinute,
  };
}

/** A title's dot stays at the end of its line where it takes two ("Quant. Methoden ·" over "Vorlesung"). */
const title = (...parts: (string | null | undefined)[]) => keepParts(joinParts(...parts), 0);

function classTitle({ series, groups }: NextClass, catalog: ProgrammeCatalog, codes: boolean): string {
  const kind = series.kind === "other" ? null : COURSE_KIND_LABEL[series.kind];
  const group = series.kind !== "lecture" && groups <= 1 ? groupLabel(series.group) : null;
  if (!series.moduleCode) return title(series.title || kind || COURSE_KIND_LABEL.other, group);
  return title(weekModuleName(catalog, series.moduleCode, codes), kind ?? series.title, group);
}

function classWords(item: NextClass, catalog: ProgrammeCatalog, codes: boolean, today: IsoDate, now: number) {
  const { session, groups } = item;
  const { usual } = session;
  const moved = changed(session);
  const off = session.status === "cancelled";
  const what = moved.room && moved.time ? "Raum und Zeit" : moved.room ? "Raum" : moved.time ? "Zeit" : null;
  const states: NextWords["states"] = [];
  if (off) states.push({ label: "fällt aus", tone: "warn" });
  else if (session.status === "changed") states.push({ label: what ? `${what} geändert` : "geändert", tone: "warn" });
  if (groups > 0) states.push({ label: "je nach Gruppe", tone: "neutral" });
  const was = moved.time && usual ? ` statt ${timeRange(usual.startMinute, usual.endMinute)}` : "";
  const room = session.room ?? (session.online ? "online" : undefined);
  const place =
    off || (groups > 1 && room !== "online")
      ? null
      : moved.room && usual?.room
        ? `${room ? `${room} ` : ""}statt ${usual.room}`
        : room;
  const runs = !off && session.date === today && session.startMinute <= now;
  const until = runs ? `läuft bis ${time(session.endMinute)}` : null;
  return {
    title: classTitle(item, catalog, codes),
    states,
    lead: joinParts(
      until ?? distance(session.date, today),
      until && !was ? null : `${timeRange(session.startMinute, session.endMinute)}${was}`,
      groups > 1 && `${groups} Gruppen`,
      place,
    ),
    row: joinParts(
      was ? `${timeRange(session.startMinute, session.endMinute)}${was}` : (until ?? `bis ${time(session.endMinute)}`),
      groups > 1 && `${groups} Gruppen`,
      place,
    ),
    chat: off ? null : unofficialLabel(session.unofficial),
  };
}

/** `codes`: the module by code and name, as the week's boxes beside it name it (`weekModuleName`). `now`: minutes after midnight. */
export function nextWords(
  item: NextItem,
  catalog: ProgrammeCatalog,
  codes: boolean,
  today: IsoDate,
  now: number,
): NextWords {
  if (item.kind === "class") return classWords(item, catalog, codes, today, now);
  const { event, date, startMinute } = item.exam;
  const guess = guessState(event);
  const runs = date === today && startMinute !== undefined && startMinute <= now;
  const { endMinute } = event;
  return {
    title: eventTitle(event),
    states: guess ? [{ label: guess.label, tone: guess.tone }] : [],
    lead: joinParts(
      runs ? (endMinute === undefined ? "läuft" : `läuft bis ${time(endMinute)}`) : distance(date, today),
      runs ? null : timeRange(startMinute, endMinute),
      examPlace(event.place),
    ),
    row: joinParts(
      startMinute === undefined ? null : endMinute !== undefined && `bis ${time(endMinute)}`,
      examPlace(event.place),
    ),
    chat: null,
  };
}
