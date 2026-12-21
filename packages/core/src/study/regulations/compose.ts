/**
 * The rules of a degree made of parts, under its composed catalog's id (`frame:part+part`): the PO and exam procedure of its first
 * part, the grade from the frame, the thesis rules of the first part that has them, the earliest last semester for all exams and
 * track choice, and the frame's Zusatzleistungen or the parts' together. A module's exam rules and the thesis's are its own
 * part's (`partRules.ts`); these stand for the degree as a whole.
 */
import { frameOf } from "../catalog/frames/index";
import type { RuleSource, StudyRules } from "./types";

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
 * is, without a limit where one part has none (noting any capped parts in the wording).
 */
function partsAdditional(own: readonly StudyRules[]): StudyRules["additional"] {
  const caps = own.map((rules) => rules.additional);
  if (caps.some((cap) => cap === null)) return null;
  const known = caps as NonNullable<StudyRules["additional"]>[];
  if (known.length === 1) return known[0] ?? null;
  const sources = known.flatMap((cap) => cap.sources);
  const limits = known.map((cap) => cap.maxEcts);
  const capped = limits.filter((limit): limit is number => limit !== null);
  if (capped.length < limits.length) {
    if (capped.length === 0) return { maxEcts: null, sources };
    const limitsText = capped.map((limit) => (limit === 0 ? "keine vorgesehen" : `bis zu ${limit} ECTS`)).join(", ");
    const wording =
      capped.length === 1
        ? `jeder Teil nach seiner eigenen Ordnung; ein Teil: ${limitsText}`
        : `jeder Teil nach seiner eigenen Ordnung; begrenzte Teile: ${limitsText}`;
    return { maxEcts: null, wording, sources };
  }
  const maxEcts = capped.reduce((total, limit) => total + limit, 0);
  if (maxEcts === 0) return { maxEcts: 0, sources };
  return { maxEcts, wording: "jeder Teil nach seiner eigenen Ordnung, zusammen", sources };
}

/** The earliest all-exams deadline across parts, merging sources when multiple parts tie on that semester. */
function earliestAllExamsBy(own: readonly StudyRules[]): StudyRules["allExamsBy"] {
  const exams = own.flatMap((rules) => (rules.allExamsBy ? [rules.allExamsBy] : []));
  if (exams.length === 0) return null;
  const min = Math.min(...exams.map((rule) => rule.studySemester));
  const tied = exams.filter((rule) => rule.studySemester === min);
  const wordings = [...new Set(tied.flatMap((rule) => (rule.wording ? [rule.wording] : [])))];
  return {
    studySemester: min,
    sources: mergeSources(tied.flatMap((rule) => rule.sources)),
    ...(wordings.length > 0 ? { wording: wordings.join("; ") } : {}),
    ...(tied.some((rule) => rule.unconfirmed) ? { unconfirmed: true as const } : {}),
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
  };
}
