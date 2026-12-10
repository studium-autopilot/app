/**
 * Alma's words on a session in the session sheet: the course's note (`CourseSeries.note`, the Alma feed's description) under the
 * head, the date's remark (`Session.remark`, the central `bemerkung`) in the day's card. A student with the Alma feed often gets
 * the same text from both; it then stands once, in the card, where it is said of this date. A remark that only repeats the card's
 * place ("online" on an online session without a room) stands not at all.
 */
import { cleanLine, type CourseSeries, type Session } from "@studium-autopilot/core";

export interface SessionWords {
  /** The course's note under the head, or null. */
  note: string | null;
  /** The date's remark in the card, or null. */
  remark: string | null;
}

const same = (a: string, b: string) => cleanLine(a).toLowerCase() === cleanLine(b).toLowerCase();

export function sessionWords(series: CourseSeries, session: Session, place: string | null): SessionWords {
  const remark = session.remark && !(place && same(session.remark, place)) ? session.remark : null;
  const note = series.note && !(session.remark && same(series.note, session.remark)) ? series.note : null;
  return { note, remark };
}

/**
 * A later session's remark in "Nächste Termine", only where it says something else than the open one's card: a weekly series'
 * "online" would stand on every row, a lecture's exam date says "Klausur" on its own.
 */
export function laterRemark(later: Session, open: Session): string | null {
  if (!later.remark) return null;
  return open.remark && same(later.remark, open.remark) ? null : later.remark;
}
