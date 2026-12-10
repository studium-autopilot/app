/**
 * `angebote.json` v1 → `StudyEvent`, talks only (Studium Generale, the faculty's series): library courses and sport dates reach
 * the app through `termine.json`, and the Welcome Center is for doctoral candidates. A talk is a voluntary event of its group.
 */
import type { StudyEvent } from "../../events/types";
import { isOnlineRoom } from "../../sources/online";
import type { V1Offer } from "../schemas/offers";
import { TOPIC } from "./events";

export function adaptOffers(entries: readonly V1Offer[]): StudyEvent[] {
  return entries.filter((entry) => entry.kategorie === "vortrag").map(adaptTalk);
}

function adaptTalk(entry: V1Offer): StudyEvent {
  // A hybrid talk (a room and Zoom) names both: the room alone would hide that students can join from home.
  const online = entry.online && !isOnlineRoom(entry.ort) ? "online" : undefined;
  const place = [entry.ort, online].filter(Boolean).join(" · ") || undefined;
  const from = entry.anmeldung?.ab;
  const until = entry.anmeldung?.bis;
  const registration: StudyEvent["registration"] =
    from || until
      ? {
          ...(from ? { from: from.date, ...(from.minute !== undefined ? { fromMinute: from.minute } : {}) } : {}),
          ...(until ? { until: until.date, ...(until.minute !== undefined ? { untilMinute: until.minute } : {}) } : {}),
        }
      : undefined;
  return {
    // A namespace of their own: offer ids ("vortrag-1234") come from another list than event ids.
    id: `central:angebote:${entry.id}`,
    source: "central",
    title: entry.titel,
    category: "event",
    start: entry.datum,
    ...(entry.von !== undefined ? { startMinute: entry.von } : {}),
    ...(entry.bis !== undefined ? { endMinute: entry.bis } : {}),
    ...(place ? { place } : {}),
    ...(entry.gruppe ? { groupId: entry.gruppe } : {}),
    ...(entry.thema ? { topic: TOPIC[entry.thema] } : {}),
    optional: true,
    estimated: false,
    resit: false,
    interimTest: false,
    ...(registration ? { registration } : {}),
    sourceUrl: entry.url,
    cancelled: false,
  };
}
