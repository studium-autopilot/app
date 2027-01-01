import { isIsoDate, type IsoDate, type Session } from "@studium-autopilot/core";

/**
 * Which session the sheet shows (`/sitzung`): the series' session on that day nearest the start it was opened at. A series can
 * meet twice a day (S100's lecture, Thursday 10:15 and 14:15), and by the day alone the 14:15 box opened the 10:15 session, the
 * chat's room for 14:15 gone with it (review 18.11.). A link without a start (an older one) opens the day's first.
 */
export function sessionOn(
  sessions: readonly Session[],
  seriesId: string,
  date: string,
  start?: number,
): Session | undefined {
  const sameDay = sessions.filter((s) => s.seriesId === seriesId && s.date === date);
  if (start === undefined || Number.isNaN(start)) return sameDay[0];
  const off = (s: Session) => Math.abs(s.startMinute - start);
  return sameDay.reduce<Session | undefined>(
    (best, s) => (best === undefined || off(s) < off(best) ? s : best),
    undefined,
  );
}

/** The sheet's route params for one session. */
export function sessionParams(session: Pick<Session, "seriesId" | "date" | "startMinute">): {
  series: string;
  date: string;
  start: string;
} {
  return { series: session.seriesId, date: session.date, start: String(session.startMinute) };
}

/** The route's `start`, minutes after midnight, or undefined where the link has none or one that is no time of a day. */
export function startParam(start: string | undefined): number | undefined {
  const minute = start && /^\d+$/.test(start) ? Number(start) : undefined;
  return minute !== undefined && minute < 24 * 60 ? minute : undefined;
}

/** The route's `date`, or null where a link carries none or one that isn't a day: the sheet's date words throw on it. */
export function dateParam(date: string | undefined): IsoDate | null {
  return isIsoDate(date) ? date : null;
}
