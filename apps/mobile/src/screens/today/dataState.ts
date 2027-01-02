/**
 * What Heute knows about its own data: which parts were never loaded, so a page never says "keine" for "not loaded" (UI review
 * 22.12.), and how old the rest is once that matters.
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { ConnectionsSnapshot } from "../../state/connections";
import { asOf, joinParts } from "../../ui/text";

type Connections = Pick<ConnectionsSnapshot, "central" | "refresh" | "uniLogin">;

/** Never loaded on this device, by what an empty part of Heute would otherwise claim. */
export interface MissingData {
  /** Deadlines, exams and events: the central data, or ILIAS's calendar for a student with a login. */
  dates: boolean;
  /** The central data, which alone brings exams and chapter lists. */
  central: boolean;
  /** Classes: the central data, or Alma's timetable for a student with a login. */
  timetable: boolean;
  /** ILIAS, for a student with a login. */
  ilias: boolean;
}

/** `hasCentral`: some central date is stored. A stop met before the first fetch, or a first fetch without its dates, is a check without data. */
export function missingData({ central, refresh, uniLogin }: Connections, hasCentral: boolean): MissingData {
  const noCentral = central.checkedAt === null || (central.state !== "current" && !hasCentral);
  const never = (feed: "ilias" | "alma") => uniLogin.stored && refresh.feedsReadAt[feed] === null;
  const ilias = never("ilias");
  return { central: noCentral, dates: noCentral || ilias, timetable: noCentral || never("alma"), ilias };
}

/** Data older than this is worth saying: the app refreshes every 15 minutes while it is used. */
export const OLD_AFTER_MS = 3 * 60 * 60_000;

/**
 * "Stand 08:12" once the data is hours old, or as a warning when the last refresh failed, as Mensa words it ("Keine Verbindung ·
 * Stand 09:12"). Null while everything is fresh, before the first data, which `missingData` names, and while a launch's or a
 * return's refresh is still reading: a date that is gone a second later only makes the page jump (Philip, 29.12.). Once those
 * parts came or failed, the line says how old the data is, whatever the documents still do. The other problems have their own notice (eduVPN, the login) or the sync note, so the line keeps to the age.
 */
export function dataAge(
  { central, refresh, uniLogin }: Connections,
  now: number,
  today: IsoDate,
): { text: string; warn: boolean } | null {
  if (refresh.reading && !refresh.silent) return null;
  // As old as its oldest part: a refresh of the documents alone makes no timetable newer.
  const { ilias, alma } = refresh.feedsReadAt;
  const read = [central.checkedAt, ...(uniLogin.stored ? [ilias, alma] : [])].filter((time) => time !== null);
  if (!read.length) return null;
  const at = Math.min(...read);
  const failed = (!refresh.running || refresh.silent) && refresh.problem !== null;
  if (!failed && now - at < OLD_AFTER_MS) return null;
  return {
    text: joinParts(failed && refresh.problem === "offline" ? "Keine Verbindung" : null, asOf(at, today)),
    warn: failed,
  };
}
