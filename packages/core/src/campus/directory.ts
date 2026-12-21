import { PROGRAMMES, type Degree, type ProgrammeId } from "../study/catalog/registry";
import { CONTACTS } from "./contacts";
import { STUDY_LINKS } from "./links";
import { PLACES, PORTALS } from "./places";
import type { CampusDirectory, Contact, WeeklySlot } from "./types";

/**
 * Hosts the directory may link to: the university, verified official Fachschaft websites (exact subdomains on multi-tenant hosts,
 * never bare `wordpress.com` or `github.io`), the Studierendenwerk and the booking services the Studienfachberatungen use. Every
 * link the page opens passes `isAllowedLink` with these.
 */
export const CAMPUS_LINK_DOMAINS: readonly string[] = [
  "uni-tuebingen.de",
  "ffwtuebingen.de",
  "my-stuwe.de",
  "supersaas.de",
  "etermin.net",
  "calendly.com",
  "fsbiotuebingen.de",
  "fachschaft.geographie-tuebingen.de",
  "fs-biochemie.de",
  "fs-politik.de",
  "fachschaft-sport-tuebingen.com",
  "fachschaftgermanistiktue.wordpress.com",
  "fs-philo.de",
  "rhetnet.wordpress.com",
  "fs-linguistics.github.io",
];

const shownTo = (degree: Degree) => (entry: { for?: readonly Degree[] }) => !entry.for || entry.for.includes(degree);
/** The university's entries, and a department's only for its own students. */
const ofDepartment = (department: string | null) => (entry: { department?: string }) =>
  entry.department === undefined || entry.department === department;

function forDegree(contact: Contact, degree: Degree): Contact {
  const people = contact.people?.filter(shownTo(degree));
  return { ...contact, hours: contact.hours.filter(shownTo(degree)), ...(people ? { people } : {}) };
}

/**
 * Kontakte & Orte for a student of `programme`: hours, people and pages that are for another degree are left out (the
 * Studienfachberatung's Master hours and the Master FAQ for a Bachelor student), and so are the offices, buildings and pages of a
 * department not the student's (the Fachbereich Wirtschaftswissenschaft's for an Informatik student). An unknown programme counts
 * as a Bachelor of no department: the university's entries only.
 */
export function campusDirectory(programme: ProgrammeId): CampusDirectory {
  const known = PROGRAMMES.find((p) => p.id === programme);
  const degree = known?.degree ?? "bachelor";
  const own = ofDepartment(known?.department ?? null);
  return {
    contacts: CONTACTS.filter(own).map((contact) => forDegree(contact, degree)),
    places: PLACES.filter(own),
    links: STUDY_LINKS.filter(own).filter(shownTo(degree)),
    portals: PORTALS.filter(own).filter(shownTo(degree)),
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
    else
      groups.set(
        key,
        slot.end === undefined
          ? { weekdays: [slot.weekday], start: slot.start }
          : { weekdays: [slot.weekday], start: slot.start, end: slot.end },
      );
  }
  return [...groups.values()]
    .map((group) => ({ ...group, weekdays: [...new Set(group.weekdays)].sort((a, b) => a - b) }))
    .sort((a, b) => (a.weekdays[0] ?? 0) - (b.weekdays[0] ?? 0) || a.start - b.start);
}
