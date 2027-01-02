/**
 * The student's degree from the profile: a single programme, or the parts of a degree
 * made of parts with the slots the app has no catalog for. `catalogOf` is the one place that loads the student's catalog.
 */
import type { IsoDate } from "../../time/isoDate";
import type { StudyProfile } from "../profile";
import type { CatalogPart, PartRole, ProgrammeCatalog } from "../rules/types";
import type { SemesterName } from "../semester/semesterName";
import { composedCatalog, composedId } from "./compose";
import { frameOf, type Frame, type Slot } from "./frames/index";
import { poForStart, programmeFamilies, type ProgrammeFamily } from "./poChoice";
import { bundledCatalog, PROGRAMMES, programmeOf, type Programme, type ProgrammeId } from "./registry";
import { forStudyStart } from "./studyStart";

export interface DegreeParts {
  frame: Frame;
  /** The parts the app has catalogs for, in the frame's order; the first is the profile's programme. */
  parts: readonly ProgrammeId[];
  /** The frame's slots without a catalog, once per slot. */
  missing: readonly PartRole[];
}

/** Roles the student doesn't choose: a frame's only catalog of them fills the slot (the Bildungswissenschaften). */
const GIVEN: readonly PartRole[] = ["education"];

const partOf = (id: string): (Programme & { part: CatalogPart }) | undefined => {
  const programme = PROGRAMMES.find((p) => p.id === id);
  return programme?.part ? (programme as Programme & { part: CatalogPart }) : undefined;
};

/** Two parts may be studied together: different Fachgebiete, and neither excludes the other's. */
export function combines(a: CatalogPart, b: CatalogPart): boolean {
  return a.subject !== b.subject && !a.excludes?.includes(b.subject) && !b.excludes?.includes(a.subject);
}

/** Whether a part may fill a slot of the frame: its role, and its own frame or one the slot accepts. */
const fits = (frame: Frame, slot: Slot, part: CatalogPart | undefined): part is CatalogPart =>
  part !== undefined &&
  part.role === slot.role &&
  (part.frame === frame.id || slot.accepts === "any" || (slot.accepts ?? []).includes(part.frame));

/** The bundled catalogs that may fill a slot of the frame in a degree that already has `chosen`, in the picker's order. */
export function partOptions(frame: Frame, slot: Slot, chosen: readonly ProgrammeId[]): Programme[] {
  const held = chosen.flatMap((id) => partOf(id)?.part ?? []);
  return PROGRAMMES.filter(
    (p) => fits(frame, slot, p.part) && !chosen.includes(p.id) && held.every((h) => combines(h, p.part as CatalogPart)),
  );
}

/**
 * The student's degree made of parts, or null for a single programme: a profile whose `parts` doesn't start with its programme,
 * or whose programme is no part. Stored parts this version lacks, or that don't fit the frame or each other, leave their slot
 * missing; a given slot without one takes the frame's only catalog of that role.
 */
export function degreeOf(profile: Pick<StudyProfile, "programme" | "parts">): DegreeParts | null {
  const stored = profile.parts;
  if (!stored || stored[0] !== profile.programme || programmeOf(profile) !== profile.programme) return null;
  const head = partOf(stored[0] ?? "");
  const frame = head && frameOf(head.part.frame);
  // A Nebenfach on its own (its Hauptfach isn't in the app) stays a single programme, as the Nebenfach tab offers it.
  if (!head || !frame || frame.slots.roles[0]?.role !== head.part.role) return null;
  const parts: ProgrammeId[] = [];
  const missing: PartRole[] = [];
  for (const slot of frame.slots.roles) {
    const { role, count } = slot;
    const wanted = stored.filter((id) => fits(frame, slot, partOf(id)?.part));
    for (let n = 0; n < count; n++) {
      const given = n === 0 && GIVEN.includes(role) ? partOptions(frame, slot, parts) : [];
      const id = [...wanted, ...(given.length === 1 ? [given[0]?.id as string] : [])].find(
        (candidate) =>
          !parts.includes(candidate) &&
          parts.every((p) => combines(partOf(p)?.part as CatalogPart, partOf(candidate)?.part as CatalogPart)),
      );
      if (id) parts.push(id);
      else missing.push(role);
    }
  }
  // The head heads its own slot's list, so it is always the first part; a frame lists its first role first.
  return parts[0] === head.id ? { frame, parts, missing } : null;
}

/**
 * The slot the student fills after the degree's first part, the picker's one step per part: the Nebenfach, the second Lehramt
 * subject. Null where the frame fills every other slot itself. Every frame has at most one such slot (a test holds it), so the
 * picker needs one step.
 */
export function partSlot(frame: Frame): Slot | null {
  const [first, ...rest] = frame.slots.roles;
  if (first && first.count > 1) return first;
  return rest.find((slot) => !GIVEN.includes(slot.role)) ?? null;
}

/**
 * The degree the profile's programme heads: the stored one, or a new one of that part alone (a profile from before parts, a
 * fresh pick). Null for a programme that heads none: a single programme, a Nebenfach on its own.
 */
export function headedDegree(profile: Pick<StudyProfile, "programme" | "parts">): DegreeParts | null {
  const programme = profile.programme;
  return degreeOf(profile) ?? (programme === undefined ? null : degreeOf({ programme, parts: [programme] }));
}

/** The degree's parts with `pick` in its `partSlot` (null: "Mein Fach fehlt"), the given slots kept, in the frame's order. */
export function withPart(degree: DegreeParts, pick: ProgrammeId | null): readonly ProgrammeId[] {
  const [head, ...rest] = degree.parts;
  if (head === undefined) return degree.parts;
  const slot = partSlot(degree.frame);
  const others = rest.filter((id) => partOf(id)?.part.role !== slot?.role);
  return (
    degreeOf({ programme: head, parts: [head, ...(pick === null ? [] : [pick]), ...others] })?.parts ?? degree.parts
  );
}

/**
 * The parts to store when the student picks `programme` in the programme picker: a degree headed by it, keeping the stored
 * degree's other parts where they still fit it; none for a programme that heads no degree, which clears them. The programme the
 * student is already in as a single programme (a B.Ed. from before parts) stays one: only the part step's pick, or "Mein Fach
 * fehlt", makes it a degree made of parts, so a sheet dismissed between the two steps changes nothing.
 */
export function partsOfPick(
  stored: Pick<StudyProfile, "programme" | "parts">,
  programme: ProgrammeId,
): readonly ProgrammeId[] | undefined {
  if (!headedDegree({ programme })) return undefined;
  if (programme === stored.programme && !degreeOf(stored)) return undefined;
  const kept = degreeOf(stored)?.parts.filter((id) => id !== programme && id !== stored.programme) ?? [];
  return degreeOf({ programme, parts: [programme, ...kept] })?.parts;
}

/** Each part's PO after the study start moved from `before` to `after`, as `poForStart` moves a single programme's (including education parts). */
export function partsForStart(
  parts: readonly ProgrammeId[],
  before: SemesterName | null,
  after: SemesterName | null,
  today: IsoDate,
  families: readonly ProgrammeFamily[] = programmeFamilies(PROGRAMMES),
): ProgrammeId[] {
  return parts.map((id) => poForStart(id, before, after, today, families));
}

/**
 * Whether the student chooses the part that carries the thesis (Lehramt: either subject, at the M.Ed. also the
 * Bildungswissenschaften): the frame lets more than one slot carry it. The degree's tracks then say where it is written, a choice
 * for later rather than one for the first start.
 */
export function choosesThesisPart(frame: Frame): boolean {
  return (
    frame.slots.roles.reduce(
      (carriers, slot) => carriers + (frame.thesis.roles.includes(slot.role) ? slot.count : 0),
      0,
    ) > 1
  );
}

/**
 * The parts to store with a programme written without them: the stored ones while the programme stays, or only its PO moves (a
 * change of study start, the Prüfungsordnung row), with the new PO first; none for another programme. Known partners that no
 * longer fit the new PO's frame are dropped, while unknown (newer-bundle) partner ids stay while the new PO still has an open slot.
 */
export function partsWith(
  stored: Pick<StudyProfile, "programme" | "parts">,
  programme: ProgrammeId | undefined,
): readonly ProgrammeId[] | undefined {
  if (!degreeOf(stored) || !stored.parts || programme === undefined) return undefined;
  if (programme === stored.programme) return stored.parts;
  const family = (id: string | undefined) => PROGRAMMES.find((p) => p.id === id)?.family;
  const nextFamily = family(programme);
  if (nextFamily === undefined || nextFamily !== family(stored.programme)) return undefined;
  const next = degreeOf({ programme, parts: [programme, ...stored.parts.slice(1)] });
  if (!next) return undefined;
  const unknown =
    next.missing.length > 0
      ? [...new Set(stored.parts.slice(1).filter((id) => !PROGRAMMES.some((p) => p.id === id)))]
      : [];
  return [...next.parts, ...unknown];
}

const composed = new Map<string, ProgrammeCatalog>();

/** The catalog of a degree made of parts, composed once per set of parts, plan (`forStudyStart`) and process. */
function degreeCatalog(degree: DegreeParts, start: SemesterName | null | undefined): ProgrammeCatalog {
  const even = degree.parts.map((part) => bundledCatalog(part));
  const parts = even.map((part) => forStudyStart(part, start));
  const moved = parts.some((part, index) => part !== even[index]);
  const key = `${composedId(degree.frame.id, degree.parts)}${moved ? " odd" : ""}`;
  const held = composed.get(key);
  if (held) return held;
  const catalog = composedCatalog(degree.frame, parts, degree.missing);
  composed.set(key, catalog);
  return catalog;
}

/** The student's catalog: their programme's, or the one composed from their degree's parts, with the plan of their study start. */
export function catalogOf(
  profile: Pick<StudyProfile, "programme" | "parts"> & Partial<Pick<StudyProfile, "studyStart">>,
): ProgrammeCatalog {
  const degree = degreeOf(profile);
  return degree
    ? degreeCatalog(degree, profile.studyStart)
    : forStudyStart(bundledCatalog(programmeOf(profile)), profile.studyStart);
}
