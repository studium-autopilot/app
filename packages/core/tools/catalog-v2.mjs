// EcoBA in the programme-catalog shape every WiWi programme fits (packages/core/src/study/rules/types.ts): build-catalog.mjs
// reads the template's module notes into parts and roles (basics, advanced, focus; compulsory, profile, …), and this turns them
// into the blocks of each track.

import { MILESTONES, TRACK_CHOICE_STUDY_SEMESTER } from "./catalog-rules.mjs";

const PROFILE_BLOCK = {
  "business,economics": { id: "profile", name: "Profilbildungsbereich" },
  economics: { id: "profileEconomics", name: "Profilbildungsbereich VWL" },
  business: { id: "profileBusiness", name: "Profilbildungsbereich BWL" },
};

function profileBlock(disciplines) {
  const key = [...disciplines].sort().join(",");
  const block = PROFILE_BLOCK[key];
  if (!block) throw new Error(`catalog-v2: no profile block for ${key}`);
  return block;
}

function trackRules(catalog, track) {
  const { rules } = catalog;
  const parts = rules.ectsByTrack[track];
  const roleCodes = (role) =>
    catalog.modules.filter((m) => m.countsTowardDegree && m.roles[track] === role).map((m) => m.code);
  const exact = (ects) => ({ min: ects, max: ects });
  const profile = rules.profile[track].map((entry) => {
    const both = entry.disciplines.length > 1;
    const codes = catalog.modules
      .filter(
        (m) =>
          m.roles[track] === "profile" && (both || entry.disciplines.some((d) => m.profileDisciplines?.includes(d))),
      )
      .map((m) => m.code);
    return { ...profileBlock(entry.disciplines), ects: exact(entry.ects), pool: { kind: "choose", codes } };
  });
  const thesis = catalog.modules.filter((m) => m.part === "thesis").map((m) => m.code);
  const focus = rules.focusAreas.byTrack[track];
  const blocks = [
    {
      id: "compulsory",
      name: "Pflichtbereich",
      ects: exact(parts.compulsory),
      pool: { kind: "modules", codes: roleCodes("compulsory") },
    },
    ...profile,
    {
      id: "keySkills",
      name: "Schlüsselqualifikationen",
      ects: exact(rules.keySkills.maxEcts),
      pool: { kind: "own", module: rules.keySkills.module },
    },
    {
      id: "focus",
      name: "Schwerpunktbereiche",
      ects: exact(focus.totalEcts),
      pool: {
        kind: "areas",
        count: { min: rules.focusAreas.areaCount, max: rules.focusAreas.areaCount },
        perArea: { min: rules.focusAreas.minEcts, max: rules.focusAreas.maxEcts },
        minByTag: focus.minAreas,
      },
    },
    { id: "thesis", name: "Bachelorarbeit", ects: exact(parts.thesis), pool: { kind: "modules", codes: thesis } },
  ];
  const modelPlan = catalog.modelPlans[track].map((entry) => {
    if (entry.kind === "module") return entry;
    // "Profilbildungsbereich BWL/VWL" in ohne Spezialisierung: either of its two profile blocks.
    const own = (disciplines) => profile.find((block) => block.id === profileBlock(disciplines).id);
    const blocks =
      entry.kind === "focus"
        ? ["focus"]
        : own(entry.disciplines)
          ? [profileBlock(entry.disciplines).id]
          : entry.disciplines.map((d) => profileBlock([d]).id);
    return { kind: "block", studySemester: entry.studySemester, ects: entry.ects, blocks };
  });
  return {
    totalEcts: rules.totalEcts,
    regularStudySemesters: rules.regularStudySemesters,
    maxStudySemesters: rules.maxStudySemesters,
    additionalMaxEcts: rules.additionalMaxEcts,
    blocks,
    sums: [],
    grade: {
      groups: [
        { blocks: ["focus", "thesis"], weight: rules.grades.focusBlockWeight },
        { blocks: ["compulsory", ...profile.map((block) => block.id)], weight: rules.grades.otherBlockWeight },
      ],
    },
    orientation: rules.orientation,
    thesis: thesis[0],
    modelPlan,
    milestones: MILESTONES,
  };
}

/** The template data read by build-catalog.mjs as a programme catalog. */
export function toProgrammeCatalog(catalog) {
  return {
    id: catalog.id,
    programme: catalog.programme,
    university: catalog.university,
    department: catalog.department,
    faculty: catalog.faculty,
    sources: catalog.sources,
    modules: catalog.modules.map((m) => ({
      code: m.code,
      title: m.title,
      titleEn: m.titleEn,
      ...(m.short ? { short: m.short } : {}),
      ects: m.ects,
      graded: m.graded,
      areas: m.areas,
      recommendedSemester: m.recommendedSemester,
      offered: m.offered,
      languages: m.languages,
      assessment: m.assessment,
      countsTowardDegree: m.countsTowardDegree,
    })),
    areas: catalog.focusAreas.map((area) => ({
      id: area.id,
      name: area.name,
      tags: area.disciplines,
      ...(area.id === catalog.rules.focusAreas.electiveStudies ? { anyModule: true } : {}),
    })),
    tracks: catalog.tracks,
    undecidedTrack: catalog.undecidedTrack,
    trackChoiceStudySemester: TRACK_CHOICE_STUDY_SEMESTER,
    rules: Object.fromEntries(catalog.tracks.map((track) => [track.id, trackRules(catalog, track.id)])),
    grades: {
      steps: catalog.rules.grades.steps,
      passedUpTo: catalog.rules.grades.passedUpTo,
      decimals: catalog.rules.grades.decimals,
    },
    gaps: catalog.gaps,
    unchecked: [],
  };
}
