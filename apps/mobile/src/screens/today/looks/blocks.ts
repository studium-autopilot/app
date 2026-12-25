import { type IsoDate, type NextItem, type ProgrammeCatalog } from "@studium-autopilot/core";
import { COURSE_KIND_LABEL, guessState, joinParts, time, timeRange, unofficialLabel } from "../../../ui/text";
import { examPlace } from "../../dates/examState";
import { groupLabel } from "../../dates/groups";
import { eventTitle } from "../../model/events";
import { weekModuleName } from "../../model/moduleNames";
import { nextWords } from "../nextText";
import type { Block } from "./dayTypes";
import { doorOf } from "./door";

export interface BlockContext {
  catalog: ProgrammeCatalog;
  today: IsoDate;
  minute: number;
  moduleColour: (code: string | undefined) => string;
  examColour: string;
  open: (item: NextItem) => void;
}

/** How long an exam without a published end is drawn. */
const EXAM_MINUTES = 120;
export const examEnd = (event: { endMinute?: number }, start: number) => event.endMinute ?? start + EXAM_MINUTES;

export function blockOf(item: NextItem, context: BlockContext): Block {
  const { catalog, today, minute } = context;
  const words = nextWords(item, catalog, false, today, minute);
  const spoken = joinParts(words.title, ...words.states.map((state) => state.label), words.lead, words.chat);
  const open = () => context.open(item);
  if (item.kind === "exam") {
    const { event, startMinute } = item.exam;
    const start = startMinute ?? 0;
    const place = examPlace(event.place) ?? null;
    return {
      key: event.id,
      start,
      end: examEnd(event, start),
      ends: event.endMinute !== undefined,
      colour: context.examColour,
      name: eventTitle(event),
      kind: null,
      group: null,
      door: doorOf(place),
      before: null,
      place,
      off: false,
      state: guessState(event)?.label ?? null,
      was: null,
      chat: null,
      unsure: false,
      exam: true,
      timed: startMinute !== undefined,
      open,
      spoken,
    };
  }
  const { session, series, groups } = item;
  const off = session.status === "cancelled";
  const { usual } = session;
  const room = session.room ?? (session.online ? "online" : null);
  // Several groups meet in different rooms: naming one of them would send the student to the wrong door.
  const known = !off && (groups <= 1 || session.online);
  const kind = series.kind === "other" ? null : COURSE_KIND_LABEL[series.kind];
  const newTime =
    usual !== undefined && (usual.startMinute !== session.startMinute || usual.endMinute !== session.endMinute);
  return {
    key: `${series.id}${session.date}${session.startMinute}`,
    start: session.startMinute,
    end: session.endMinute,
    ends: true,
    colour: context.moduleColour(series.moduleCode),
    name: series.moduleCode ? weekModuleName(catalog, series.moduleCode, false) : series.title || kind || "",
    kind,
    group: series.kind !== "lecture" && groups <= 1 ? groupLabel(series.group) : null,
    door: known ? doorOf(room) : null,
    before: known && usual?.room !== undefined && usual.room !== session.room ? doorOf(usual.room) : null,
    place: known ? room : off ? null : `${groups} Gruppen`,
    off,
    state: words.states.find((state) => state.tone === "warn")?.label ?? null,
    was: !off && newTime ? `statt ${timeRange(usual.startMinute, usual.endMinute)}` : null,
    chat: off ? null : unofficialLabel(session.unofficial),
    unsure: groups > 0,
    exam: false,
    timed: true,
    open,
    spoken,
  };
}

/** "Übung Gruppe 4". While the student's own group isn't known, naming one would say that it is theirs. */
export const kindOf = ({ kind, group, unsure }: Block) => [kind, !unsure && group].filter(Boolean).join(" ");

/** The same for a class of the rest of the day, where a lecture goes without saying; empty for one. */
export const extraKind = (block: Block) => (block.kind === COURSE_KIND_LABEL.lecture ? "" : kindOf(block));

/** "10:15 bis 11:45", or only the start. */
export const span = (block: Block) => (block.ends ? `${time(block.start)} bis ${time(block.end)}` : time(block.start));

/** "10:15–11:45", or only the start. */
export const shortSpan = (block: Block) => timeRange(block.start, block.ends ? block.end : undefined);

/** Minutes as hours: "2:35". */
export const hours = (minutes: number) => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

/** Parallel blocks share the width: each in the first lane free from its start, `of` lanes where they overlap. */
export function lanesOf(blocks: readonly Block[]): { block: Block; lane: number; of: number }[] {
  const result: { block: Block; lane: number; of: number }[] = [];
  let group: { block: Block; lane: number }[] = [];
  let end = -1;
  const close = () => {
    const of = Math.max(0, ...group.map((item) => item.lane)) + 1;
    result.push(...group.map((item) => ({ ...item, of })));
    group = [];
  };
  for (const block of blocks) {
    if (block.start >= end) close();
    let lane = 0;
    while (group.some((item) => item.lane === lane && item.block.end > block.start)) lane++;
    group.push({ block, lane });
    end = Math.max(end, block.end);
  }
  close();
  return result;
}
