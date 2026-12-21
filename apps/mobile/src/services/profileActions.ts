/**
 * Synced writes for the student's profile: programme, PO, degree parts, track, study start and first-start answers. Each write is
 * one transaction stamped inside it (`syncedWrite`), read and merged field by field (`data/profileRow.ts`), then replaces the
 * in-memory copy and aligns document tracking (`followProgramme`).
 */
import * as core from "@studium-autopilot/core";
import type {
  IsoDate,
  ProgrammeFamily,
  ProgrammeId,
  SemesterName,
  StudyProfile,
  TrackChoice,
} from "@studium-autopilot/core";
import { profileOf, profileRow, provisionalHeld, writeProfileFields, type ProfilePatch } from "../data/profileRow";
import type { AnsweredTrack } from "../state/store";
import { followProgramme } from "./documents";
import { syncedWrite } from "./rowWrite";
import type { Runtime } from "./runtime";

/**
 * Who writes the profile. An answer of the first start is provisional (docs/sync.md › First start): the student may have set up
 * another device whose profile hasn't come down yet, and that profile wins over it field by field on every device. An edit stands.
 */
export type ProfileSource = "firstStart" | "edit";

/**
 * Writes the fields `patch` names into the stored profile, read and written in one transaction, field by field: a field a merge
 * brought meanwhile stays unless the patch names it, and a first start's answer gives way to a field another device wrote for
 * real (`data/profileRow.ts`). Track ids belong to a programme: a track the programme doesn't have goes back to open, so a change
 * of programme asks for the choice again; the two are written together, so a merge never pairs one device's programme with
 * another's track. Module states and courses stay; codes the new catalog doesn't know simply don't count there.
 *
 * A study start written without a programme takes the PO along from the PO stored here, in this same transaction (`poForStart`),
 * so a programme that sync, Obsidian or a pending sign-in brought meanwhile is the one that moves, never one a screen still showed:
 * an edit moves it from the stored start to the new one (from none where no start was stored, so the newest PO, the default
 * without a start, follows the start the student sets later), and so does each start tap of the first start (`followFirstStart`);
 * its completion checks it against its final start alone (`completeFirstStart`). A first start's answer, its completion included,
 * that reaches the write once the
 * stored profile is onboarded is dropped: that first start is over (its completion ran, or another device's finished profile
 * synced in), and its answer would undo the completion's check. The store drops a completion once it shows the profile
 * onboarded; this check covers the merge that commits between that look and the write. `onlyIf` drops the write unless the
 * stored profile still is what the caller's choice was made for.
 */
export async function writeProfile(
  rt: Runtime,
  patch: ProfilePatch,
  source: ProfileSource,
  onlyIf?: (stored: StudyProfile) => boolean,
): Promise<void> {
  await profileWrite(rt, patch, source, onlyIf);
}

/** A study start moving `from` one semester `to` another, for `poForStart`. */
interface StartMove {
  from: SemesterName | null;
  to: SemesterName;
}

/**
 * The first start's study start moved on the screen, which holds the start until the completion: the stored PO follows it inside
 * the write (`poForStart`), so each tap moves the PO the tap before left, however fast they come, never one the screen still
 * showed. The screen's Variante belongs to the PO it was answered for, so the screen needs no word of the move. Dropped once the
 * profile is onboarded.
 */
export async function followFirstStart(rt: Runtime, from: SemesterName, to: SemesterName): Promise<void> {
  await profileWrite(rt, {}, "firstStart", undefined, { from, to });
}

/**
 * The first start completes with the study start the screen held: the stored PO is checked against that start alone, and the
 * Variante is kept only under the PO it was answered for. A PO that moved since (a start tap's write still on its way when the
 * student finished, sync, Obsidian, or this check) asks for its own, also where the two POs share track ids (B.A.
 * Erziehungswissenschaft PO 2018 and Soziale Arbeit und Weiterbildung PO 2026): the same id needn't be the same answer.
 */
export async function completeFirstStart(
  rt: Runtime,
  studyStart: SemesterName,
  track: "open" | AnsweredTrack,
): Promise<void> {
  await profileWrite(
    rt,
    (stored) => {
      const today = core.berlinToday(rt.deps.clock);
      const programme =
        stored.programme === undefined ? undefined : core.poForStart(stored.programme, studyStart, studyStart, today);
      const parts = movedParts(stored, studyStart, studyStart, today);
      const nextParts = parts ?? core.partsWith(stored, programme);
      const catalogId = core.catalogOf({
        ...(programme === undefined ? {} : { programme }),
        ...(nextParts ? { parts: nextParts } : {}),
      }).id;
      const kept = track !== "open" && track.of === catalogId ? track.id : "open";
      return {
        studyStart,
        onboarded: true,
        ...(programme !== stored.programme ? { programme } : {}),
        ...(parts ? { parts } : {}),
        track: kept,
      };
    },
    "firstStart",
  );
}

/**
 * Einstellungen › Studiengang: a programme family picked. The family the student is in keeps its PO; another one takes the PO
 * the stored study start puts the student under, read in this write, so a start that sync brought since the sheet showed it
 * picks the PO, as it would for a start edit. The programme and parts the student already has write nothing (a sheet dismissed
 * before its part step): a fresh stamp of the same choice would win over a degree another device composed meanwhile.
 */
export async function chooseFamily(rt: Runtime, family: ProgrammeFamily): Promise<void> {
  const pick = (stored: StudyProfile) => {
    const programme = core.poOfFamily(
      family,
      core.programmeOf(stored),
      stored.studyStart,
      core.berlinToday(rt.deps.clock),
    );
    // A part heads its degree with the stored degree's other parts that still fit it (`partsOfPick`).
    return { programme, parts: core.partsOfPick(stored, programme) };
  };
  await profileWrite(
    rt,
    (stored) => pick(stored),
    "edit",
    (stored) => {
      const { programme, parts } = pick(stored);
      return programme !== stored.programme || JSON.stringify(parts ?? null) !== JSON.stringify(stored.parts ?? null);
    },
  );
}

/**
 * A degree's parts with each part's PO moved with the study start as a single programme's moves (`partsForStart`); null for a
 * single programme or where no part's PO moves.
 */
function movedParts(
  profile: StudyProfile,
  from: SemesterName | null,
  to: SemesterName,
  today: IsoDate,
): ProgrammeId[] | null {
  if (!core.degreeOf(profile) || !profile.parts) return null;
  const parts = core.partsForStart(profile.parts, from, to, today);
  return parts.some((id, i) => id !== profile.parts?.[i]) ? parts : null;
}

/**
 * `writeProfile`, also for a patch worked out from the stored profile inside the write and for a start that moves without being
 * written (`move`).
 */
async function profileWrite(
  rt: Runtime,
  patch: ProfilePatch | ((stored: StudyProfile) => ProfilePatch),
  source: ProfileSource,
  onlyIf?: (stored: StudyProfile) => boolean,
  move?: StartMove,
): Promise<void> {
  const { stamper } = rt;
  const device = rt.device.deviceId;
  const stored = await syncedWrite(rt, async (tx) => {
    const held = await profileRow(tx);
    const { profile, onboarded } = profileOf(held);
    if (source === "firstStart" && onboarded) return { profile, onboarded };
    if (onlyIf && !onlyIf(profile)) return { profile, onboarded };
    const asked = typeof patch === "function" ? patch(profile) : patch;
    const fields: ProfilePatch = { ...asked };
    const start = asked.studyStart;
    // An edit's PO moves from the stored start, also none (the newest PO is then the default, never a choice); first-start answers
    // leave it (a start tap moves it, `move`, and the completion checks it, `completeFirstStart`).
    const follows = move ?? (start && source === "edit" ? { from: profile.studyStart ?? null, to: start } : null);
    if (follows && !("programme" in asked) && profile.programme !== undefined) {
      const today = core.berlinToday(rt.deps.clock);
      const po = core.poForStart(profile.programme, follows.from, follows.to, today);
      const parts = movedParts(profile, follows.from, follows.to, today);
      if (parts) fields.parts = parts;
      if (po !== profile.programme) fields.programme = po;
    }
    if (move && Object.keys(fields).length === 0) return { profile, onboarded };
    // Programme, parts and track are one choice: written together, so no merge pairs one device's parts with another's programme.
    if ("programme" in fields || "track" in fields || "parts" in fields) {
      const programme = "programme" in fields ? fields.programme : profile.programme;
      const parts = "parts" in fields ? fields.parts : core.partsWith(profile, programme);
      const track = ("track" in fields ? fields.track : profile.track) ?? "open";
      const catalog = core.catalogOf({
        ...(programme === undefined ? {} : { programme }),
        ...(parts ? { parts } : {}),
      });
      fields.programme = programme;
      fields.parts = parts;
      fields.track = track === "open" || catalog.tracks.some((one) => one.id === track) ? track : "open";
    }
    await writeProfileFields(
      tx,
      fields,
      source === "firstStart" ? stamper.provisional(tx, provisionalHeld(held, device)) : stamper.next(tx),
    );
    return profileOf(await profileRow(tx));
  });
  rt.user = { ...rt.user, profile: stored.profile, onboarded: stored.onboarded };
  await followProgramme(rt);
}

/** Preserves a Lehramt student's chosen thesis-carrying part across part changes (adding, swapping or removing Subject 2). */
function remappedThesisTrack(
  stored: StudyProfile,
  head: ProgrammeId,
  parts: readonly ProgrammeId[],
): TrackChoice | undefined {
  const track = stored.track;
  const nextDegree = track && track !== "open" ? core.degreeOf({ programme: head, parts }) : null;
  if (!nextDegree || !core.choosesThesisPart(nextDegree.frame)) return undefined;
  const oldCat = core.catalogOf(stored);
  const newCat = core.catalogOf({ programme: head, parts });
  const oldRules = oldCat.rules[track];
  if (!oldRules) return undefined;
  const slotRole = core.partSlot(nextDegree.frame)?.role;
  const carrierOf = (cat: typeof oldCat, id: TrackChoice) => {
    const idx = cat.rules[id]?.parts?.findIndex((p) => p.track === "withThesis") ?? -1;
    return { idx, part: idx >= 0 ? cat.composition?.parts[idx] : undefined };
  };
  const old = carrierOf(oldCat, track);
  const intent = old.part
    ? old.idx > 0 && old.part.role === slotRole
      ? ({ kind: "slot" } as const)
      : ({ kind: "id", id: old.part.id } as const)
    : oldCat.composition
      ? ({ kind: "slot" } as const)
      : oldRules.thesis !== undefined
        ? ({ kind: "id", id: head } as const)
        : ({ kind: "notHead" } as const);
  const matches = newCat.tracks.filter(({ id }) => {
    const next = carrierOf(newCat, id);
    if (intent.kind === "id") return next.part?.id === intent.id;
    return intent.kind === "slot"
      ? next.part
        ? next.idx > 0 && next.part.role === slotRole
        : next.idx === -1
      : next.part?.id !== head;
  });
  return matches.length === 1 ? matches[0]?.id : undefined;
}

function poAllowed(
  held: ProgrammeId | undefined,
  po: ProgrammeId,
  start: SemesterName | null,
  today: IsoDate,
): boolean {
  const family = held !== undefined ? core.familyOf(po) : undefined;
  return Boolean(
    family?.pos.some((one) => one.id === held) &&
    (po === held || core.poChoices(family, start, today).some((one) => one.id === po)),
  );
}

/**
 * The picker's part step: the degree's parts with the student's pick (`withPart`), written only while the stored programme still is
 * the first part the step showed, so a programme another device chose meanwhile is never paired with this pick.
 */
export async function chooseParts(rt: Runtime, head: ProgrammeId, parts: readonly ProgrammeId[]): Promise<void> {
  await profileWrite(
    rt,
    (stored) => {
      const track = remappedThesisTrack(stored, head, parts);
      return { programme: head, parts, ...(track ? { track } : {}) };
    },
    "edit",
    (stored) => core.programmeOf(stored) === head,
  );
}

/**
 * The Prüfungsordnung row's choice, a PO of the family the row showed: written only while the stored programme is of that family
 * and the stored start allows the PO (or it is already the student's).
 */
export async function choosePo(rt: Runtime, po: ProgrammeId): Promise<void> {
  await writeProfile(rt, { programme: po }, "edit", (stored) =>
    poAllowed(core.programmeOf(stored), po, stored.studyStart, core.berlinToday(rt.deps.clock)),
  );
}

/**
 * The Prüfungsordnung row's choice for a part of a composed degree (`partIndex`): written only while the stored degree still holds
 * a PO of that family at `partIndex` and the stored start allows the PO (or it is already held there).
 */
export async function choosePartPo(rt: Runtime, partIndex: number, po: ProgrammeId): Promise<void> {
  await profileWrite(
    rt,
    (stored) => {
      const degree = core.degreeOf(stored);
      if (!degree) return {};
      const parts = degree.parts.map((id, index) => (index === partIndex ? po : id));
      return partIndex === 0 ? { programme: po, parts } : { parts };
    },
    "edit",
    (stored) =>
      Number.isInteger(partIndex) &&
      partIndex >= 0 &&
      poAllowed(core.degreeOf(stored)?.parts[partIndex], po, stored.studyStart, core.berlinToday(rt.deps.clock)),
  );
}
