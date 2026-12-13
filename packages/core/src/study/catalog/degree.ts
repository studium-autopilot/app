/**
 * The student's degree from the profile (docs/study-model.md › Degrees made of parts): a single programme, or the parts of a degree
 * made of parts with the slots the app has no catalog for. `catalogOf` is the one place that loads the student's catalog.
 */
import type { StudyProfile } from "../profile";
import type { CatalogPart, PartRole, ProgrammeCatalog } from "../rules/types";
import { composedCatalog, composedId } from "./compose";
import { frameOf, type Frame, type Slot } from "./frames/index";
import { bundledCatalog, PROGRAMMES, programmeOf, type Programme, type ProgrammeId } from "./registry";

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
  part !== undefined && part.role === slot.role && (part.frame === frame.id || (slot.accepts ?? []).includes(part.frame));

/** The bundled catalogs that may fill a slot of the frame in a degree that already has `chosen`, in the picker's order. */
export function partOptions(frame: Frame, slot: Slot, chosen: readonly ProgrammeId[]): Programme[] {
  const held = chosen.flatMap((id) => partOf(id)?.part ?? []);
  return PROGRAMMES.filter((p) => fits(frame, slot, p.part) && !chosen.includes(p.id) && held.every((h) => combines(h, p.part as CatalogPart)));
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
        (candidate) => !parts.includes(candidate) && parts.every((p) => combines(partOf(p)?.part as CatalogPart, partOf(candidate)?.part as CatalogPart)),
      );
      if (id) parts.push(id);
      else missing.push(role);
    }
  }
  // The head heads its own slot's list, so it is always the first part; a frame lists its first role first.
  return parts[0] === head.id ? { frame, parts, missing } : null;
}

/**
 * The parts to store with a programme written without them: the stored ones while the programme stays, or only its PO moves (a
 * change of study start, the Prüfungsordnung row), with the new PO first; none for another programme.
 */
export function partsWith(stored: Pick<StudyProfile, "programme" | "parts">, programme: ProgrammeId | undefined): readonly ProgrammeId[] | undefined {
  if (!degreeOf(stored) || !stored.parts || programme === undefined) return undefined;
  if (programme === stored.programme) return stored.parts;
  const family = (id: string | undefined) => PROGRAMMES.find((p) => p.id === id)?.family;
  return family(programme) === family(stored.programme) ? [programme, ...stored.parts.slice(1)] : undefined;
}

const composed = new Map<string, ProgrammeCatalog>();

/** The catalog of a degree made of parts, composed once per set of parts and process. */
export function degreeCatalog(degree: DegreeParts): ProgrammeCatalog {
  const id = composedId(degree.frame.id, degree.parts);
  const held = composed.get(id);
  if (held) return held;
  const catalog = composedCatalog(degree.frame, degree.parts.map((part) => bundledCatalog(part)), degree.missing);
  composed.set(id, catalog);
  return catalog;
}

/** The student's catalog: their programme's, or the one composed from their degree's parts. */
export function catalogOf(profile: Pick<StudyProfile, "programme" | "parts">): ProgrammeCatalog {
  const degree = degreeOf(profile);
  return degree ? degreeCatalog(degree) : bundledCatalog(programmeOf(profile));
}
