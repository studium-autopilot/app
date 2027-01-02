import { PROGRAMMES, type Degree, type ProgrammeId } from "../study/catalog/registry";
import type { ProgrammeCatalog } from "../study/rules/types";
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

type DirectoryInput = ProgrammeId | Pick<ProgrammeCatalog, "id" | "department" | "composition">;

interface Scope {
  departments: ReadonlySet<string>;
  degrees: ReadonlySet<Degree>;
  byDepartment: ReadonlyMap<string, ReadonlySet<Degree>>;
  /** The programmes' families (`Programme.family`): the id without the PO. */
  families: ReadonlySet<string>;
}

function scopeOf(input: DirectoryInput): Scope {
  const departments = new Set<string>();
  const degrees = new Set<Degree>();
  const byDepartment = new Map<string, Set<Degree>>();
  const families = new Set<string>();
  const add = (department: string | null | undefined, known: (typeof PROGRAMMES)[number] | undefined) => {
    const degree = known?.degree;
    if (known) families.add(known.family);
    if (department) departments.add(department);
    if (degree) {
      degrees.add(degree);
      if (department) {
        let set = byDepartment.get(department);
        if (!set) {
          set = new Set();
          byDepartment.set(department, set);
        }
        set.add(degree);
      }
    }
  };
  if (typeof input === "string") {
    const known = PROGRAMMES.find((p) => p.id === input);
    add(known?.department, known);
  } else if (input.composition?.parts.length) {
    if (input.department) departments.add(input.department);
    for (const part of input.composition.parts) {
      const known = PROGRAMMES.find((p) => p.id === part.id);
      add(part.department ?? known?.department, known);
    }
  } else {
    const known = PROGRAMMES.find((p) => p.id === input.id);
    add(input.department ?? known?.department, known);
  }
  if (!degrees.size) degrees.add("bachelor");
  return { departments, degrees, byDepartment, families };
}

const degreesFor = (scope: Scope, department: string | undefined): ReadonlySet<Degree> =>
  (department ? scope.byDepartment.get(department) : undefined) ?? scope.degrees;

const shownTo = (degrees: ReadonlySet<Degree>) => (entry: { for?: readonly Degree[] }) =>
  !entry.for || entry.for.some((d) => degrees.has(d));
/** The university's entries, and a department's only for its own students. */
const ofDepartments = (departments: ReadonlySet<string>) => (entry: { department?: string }) =>
  entry.department === undefined || departments.has(entry.department);

/** The office with the hours and people for these degrees and programme families only. */
function forStudent(contact: Contact, degrees: ReadonlySet<Degree>, families: ReadonlySet<string>): Contact {
  const matches = (entry: { for?: readonly Degree[]; programmes?: readonly string[] }) =>
    shownTo(degrees)(entry) && (!entry.programmes || entry.programmes.some((family) => families.has(family)));
  const people = contact.people?.filter(matches);
  return { ...contact, hours: contact.hours.filter(matches), ...(people ? { people } : {}) };
}

/**
 * Kontakte & Orte for a student of `programme` (a programme id or the student's catalog, composed degrees included): hours,
 * people and pages that are for another degree are left out (the Studienfachberatung's Master hours and the Master FAQ for a
 * Bachelor student), and so are the offices, buildings and pages of a department none of the student's parts belong to (the
 * Fachbereich Wirtschaftswissenschaft's for an Informatik student). An unknown programme counts as a Bachelor of no department:
 * the university's entries only.
 */
export function campusDirectory(programme: DirectoryInput): CampusDirectory {
  const scope = scopeOf(programme);
  const own = ofDepartments(scope.departments);
  return {
    contacts: CONTACTS.filter(own)
      .filter((contact) => shownTo(degreesFor(scope, contact.department))(contact))
      .filter(({ programmes }) => !programmes || programmes.some((family) => scope.families.has(family)))
      .map((contact) => forStudent(contact, degreesFor(scope, contact.department), scope.families))
      // An adviser's office left with nobody, no hours and no address to write to is for the department's other programmes.
      .filter(({ people, hours, email, phone }) => people?.length !== 0 || hours.length > 0 || email || phone),
    places: PLACES.filter(own),
    links: STUDY_LINKS.filter(own)
      .filter((link) => shownTo(degreesFor(scope, link.department))(link))
      .filter(({ programmes }) => !programmes || programmes.some((family) => scope.families.has(family))),
    portals: PORTALS.filter(own).filter((portal) => shownTo(degreesFor(scope, portal.department))(portal)),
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
