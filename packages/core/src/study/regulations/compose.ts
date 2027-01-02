/**
 * The rules of a degree made of parts, under its composed catalog's id (`frame:part+part`): the PO and exam procedure of its first
 * part, the grade from the frame, the thesis rules of the first part that has them, the earliest last semester for all exams and
 * track choice, and the frame's Zusatzleistungen or the parts' together. A module's exam rules and the thesis's are its own
 * part's (`partRules.ts`); these stand for the degree as a whole.
 */
import { frameOf } from "../catalog/frames/index";
import type { PartAllExamsBy, RuleSource, StudyRules } from "./types";

const sourceKey = (source: RuleSource) =>
  `${source.doc}\0${source.ref ?? ""}\0${source.page ?? ""}\0${source.kind}\0${source.url ?? ""}`;

function mergeSources(sources: readonly RuleSource[]): RuleSource[] {
  const seen = new Set<string>();
  return sources.filter((source) => {
    const key = sourceKey(source);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Each part's Zusatzleistungen under its own cap (KRPO 2021 § 2 Abs. 5 S. 1: "für den jeweiligen Teilstudiengang", up to what its
 * Besonderer Teil allows), so the degree's are their sum, as the composed catalog's `additionalMaxEcts`; unknown where one part's
 * is, without a degree-wide limit where one part has none, with per-part limits in `byPart` whenever parts carry caps.
 */
function partsAdditional(own: readonly StudyRules[]): StudyRules["additional"] {
  const caps = own.map((rules) => rules.additional);
  if (caps.some((cap) => cap === null)) return null;
  const known = caps as NonNullable<StudyRules["additional"]>[];
  if (known.length === 1) return known[0] ?? null;
  const sources = mergeSources(known.flatMap((cap) => cap.sources));
  const unconfirmed = known.some((cap) => cap.unconfirmed) ? { unconfirmed: true as const } : {};
  const byPart = own.map((rules, index) => ({
    part: rules.catalogId,
    maxEcts: (known[index] as NonNullable<StudyRules["additional"]>).maxEcts,
  }));
  const capped = byPart.filter((entry): entry is { part: string; maxEcts: number } => entry.maxEcts !== null);
  if (capped.length < byPart.length) {
    if (capped.length === 0) return { maxEcts: null, sources, ...unconfirmed };
    return { maxEcts: null, byPart, sources, ...unconfirmed };
  }
  const maxEcts = capped.reduce((total, entry) => total + entry.maxEcts, 0);
  if (maxEcts === 0) return { maxEcts: 0, sources, ...unconfirmed };
  return { maxEcts, byPart, sources, ...unconfirmed };
}

/**
 * The earliest all-exams deadline across parts, merging sources when multiple parts tie on that semester. Identical exceptions
 * across all tied parts stay on `wording`; where tied parts differ, each part's own exception stays scoped in `byPart`.
 */
function earliestAllExamsBy(own: readonly StudyRules[]): StudyRules["allExamsBy"] {
  const exams = own.flatMap((rules) => (rules.allExamsBy ? [{ part: rules.catalogId, rule: rules.allExamsBy }] : []));
  if (exams.length === 0) return null;
  const min = Math.min(...exams.map(({ rule }) => rule.studySemester));
  const tied = exams.filter(({ rule }) => rule.studySemester === min);
  const firstWording = tied[0]?.rule.wording;
  const sameWording = tied.every(({ rule }) => rule.wording === firstWording);
  const byPart: PartAllExamsBy[] = sameWording
    ? []
    : tied.flatMap(({ part, rule }) =>
        rule.wording
          ? [
              {
                part,
                wording: rule.wording,
                sources: rule.sources,
                ...(rule.unconfirmed ? { unconfirmed: true as const } : {}),
              },
            ]
          : [],
      );
  return {
    studySemester: min,
    sources: mergeSources(tied.flatMap(({ rule }) => rule.sources)),
    ...(sameWording && firstWording ? { wording: firstWording } : {}),
    ...(byPart.length > 0 ? { byPart } : {}),
    ...(tied.some(({ rule }) => rule.unconfirmed) ? { unconfirmed: true as const } : {}),
  };
}

/** The frame and part ids of a composed catalog id; null for a catalog's own id. */
function composedParts(catalogId: string): { frame: string; parts: string[] } | null {
  const at = catalogId.indexOf(":");
  if (at < 0) return null;
  return { frame: catalogId.slice(0, at), parts: catalogId.slice(at + 1).split("+") };
}

export function composedRules(catalogId: string, ruleOf: (id: string) => StudyRules | null): StudyRules | null {
  const ids = composedParts(catalogId);
  const frame = ids && frameOf(ids.frame);
  if (!ids || !frame) return null;
  const parts = ids.parts.map(ruleOf);
  const [head] = parts;
  if (!head || parts.some((rules) => rules === null)) return null;
  const own = parts as StudyRules[];
  const first = <T>(pick: (rules: StudyRules) => T | null) => own.map(pick).find((value) => value !== null) ?? null;
  const earliestTrackChoice =
    own
      .flatMap((rules) => (rules.trackChoice ? [rules.trackChoice] : []))
      .sort((a, b) => a.studySemester - b.studySemester)[0] ?? null;
  const additional = frame.additional
    ? {
        maxEcts: frame.additional.maxEcts,
        sources: frame.additional.sources,
        ...(frame.additional.wording ? { wording: frame.additional.wording } : {}),
      }
    : partsAdditional(own);
  const { weights: _weights, unweighed: _unweighed, ...grade } = frame.grade;
  const further = own.flatMap((rules) => (rules.further ?? []).map((rule) => ({ ...rule, part: rules.catalogId })));
  return {
    catalogId,
    po: head.po,
    procedure: head.procedure,
    allExamsBy: earliestAllExamsBy(own),
    trackChoice: earliestTrackChoice,
    thesis: first((rules) => rules.thesis),
    abroadApplication: first((rules) => rules.abroadApplication),
    grade,
    additional,
    ...(further.length > 0 ? { further } : {}),
  };
}
