import { PROGRAMMES, type Degree, type ProgrammeId } from "../study/catalog/registry";
import { CONTACTS } from "./contacts";
import { STUDY_LINKS } from "./links";
import { PLACES, PORTALS } from "./places";
import type { CampusDirectory, Contact, WeeklySlot } from "./types";

/**
 * Hosts the directory may link to: the university and the Fachschaft (as the central data), the Studierendenwerk and the two
 * booking services the Studienfachberatung uses. Every link the page opens passes `isAllowedLink` with these.
 */
export const CAMPUS_LINK_DOMAINS: readonly string[] = ["uni-tuebingen.de", "ffwtuebingen.de", "my-stuwe.de", "supersaas.de", "etermin.net"];

const shownTo = (degree: Degree) => (entry: { for?: readonly Degree[] }) => !entry.for || entry.for.includes(degree);

function forDegree(contact: Contact, degree: Degree): Contact {
  const people = contact.people?.filter(shownTo(degree));
  return { ...contact, hours: contact.hours.filter(shownTo(degree)), ...(people ? { people } : {}) };
}

/**
 * Kontakte & Orte for a student of `programme`: hours, people and pages that are for another degree are left out (the
 * Studienfachberatung's Master hours and the Master FAQ for a Bachelor student). An unknown programme counts as a Bachelor.
 */
export function campusDirectory(programme: ProgrammeId): CampusDirectory {
  const degree = PROGRAMMES.find((p) => p.id === programme)?.degree ?? "bachelor";
  return {
    contacts: CONTACTS.map((contact) => forDegree(contact, degree)),
    places: PLACES,
    links: STUDY_LINKS.filter(shownTo(degree)),
    portals: PORTALS.filter(shownTo(degree)),
  };
}

/** Weekdays (1 = Monday, ascending) that share the same hours. */
export interface SlotGroup {
  weekdays: readonly number[];
  start: number;
  end?: number;
}

/** Slots with the same times on several days as one group ("Di, Mi 10:00–12:00"), in the order of their first weekday. */
export function groupSlots(slots: readonly WeeklySlot[]): SlotGroup[] {
  const groups = new Map<string, { weekdays: number[]; start: number; end?: number }>();
  for (const slot of slots) {
    const key = `${slot.start}-${slot.end ?? ""}`;
    const group = groups.get(key);
    if (group) group.weekdays.push(slot.weekday);
    else groups.set(key, slot.end === undefined ? { weekdays: [slot.weekday], start: slot.start } : { weekdays: [slot.weekday], start: slot.start, end: slot.end });
  }
  return [...groups.values()]
    .map((group) => ({ ...group, weekdays: [...new Set(group.weekdays)].sort((a, b) => a - b) }))
    .sort((a, b) => (a.weekdays[0] ?? 0) - (b.weekdays[0] ?? 0) || a.start - b.start);
}
