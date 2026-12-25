import type { IsoDate } from "@studium-autopilot/core";
import { time } from "../../../../ui/text";
import { extraKind } from "../blocks";
import type { Block, Day } from "../dayTypes";
import { doorShort } from "../door";
import { isPast, type Ribbon } from "./ribbon";

export interface ProgrammeRow {
  block: Block;
  date: IsoDate;
  time: string;
  /** "Übung Gruppe 4", "Raum geändert", "statt HS 10", "je nach Gruppe". */
  notes: readonly string[];
  changed: boolean;
  room: string | null;
  building: string | null;
}

/** The usual room of a class that moved, with its building where that is another one: "statt Neue Aula, HS 10". */
export function insteadOf({ door, before }: Block): string | null {
  if (!before) return null;
  const building = before.building === door?.building ? null : before.building;
  return `statt ${[building, doorShort(before)].filter(Boolean).join(", ")}`;
}

/** The classes still ahead that the ribbon can't say in full, or all of them where there is no ribbon; in their order. */
export function programmeOf(day: Day, ribbon: Ribbon | null): ProgrammeRow[] {
  const drawn = new Set(day.blocks.map((block) => block.key));
  // What fell out today while the poster is about another day.
  const gone = day.later.filter((block) => !drawn.has(block.key));
  const rest = day.blocks.filter(
    (block) => block.key !== day.lead?.key && !isPast(day, block) && !ribbon?.said.has(block.key),
  );
  return [
    ...gone.map((block) => rowOf(block, day.today, "heute")),
    ...rest.map((block) => rowOf(block, day.date, null)),
  ];
}

function rowOf(block: Block, date: IsoDate, when: string | null): ProgrammeRow {
  const { door } = block;
  const notes = [
    when,
    extraKind(block) || null,
    block.off ? "fällt aus" : block.state,
    block.was,
    insteadOf(block),
    block.unsure ? "je nach Gruppe" : null,
    block.chat,
  ];
  return {
    block,
    date,
    time: block.timed ? time(block.start) : "ohne Uhrzeit",
    notes: notes.filter((note) => note !== null),
    changed: block.off || block.state !== null,
    room: door ? doorShort(door) : block.off ? null : block.place,
    building: door?.building ?? null,
  };
}
