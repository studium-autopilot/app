// Generator for packages/core/data/catalogs/ecoba-po2023.json: module data from the 87 module notes and the model plans of the
// Obsidian template (Studium Autopilot EcoBA), rules from catalog-rules.mjs, turned into blocks by catalog-v2.mjs. Run from the
// repo root:
//
//   node packages/core/tools/build-catalog.mjs [<template folder>]
//
// The template folder defaults to the plugin checkout "../../Obsidian/Studium Autopilot EcoBA/Studium Autopilot". The script
// fails on any field it does not understand instead of guessing, and checks the result (codes, plan sums, orientation flags)
// before writing.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { argv, stdout } from "node:process";
import { FOCUS_AREAS, GAPS, RULES, SOURCES, TRACKS, UNDECIDED_TRACK } from "./catalog-rules.mjs";
import { toProgrammeCatalog } from "./catalog-v2.mjs";
import { parseFrontmatter } from "./frontmatter.mjs";

const repo = resolve(import.meta.dirname, "../../..");
const template = resolve(argv[2] ?? join(repo, "../../Obsidian/Studium Autopilot EcoBA/Studium Autopilot"));
const output = join(repo, "packages/core/data/catalogs/ecoba-po2023.json");

const PARTS = {
  Grundstudium: "basics",
  "Profil & Vertiefung": "advanced",
  Schwerpunkt: "focus",
  Weitere: "other",
};
const ROLES = {
  Pflicht: "compulsory",
  "Elective Studies": "electiveStudies",
  "Schwerpunktbereich (siehe bereich) oder Elective Studies": "focus",
  Abschlussmodul: "thesis",
  Schlüsselqualifikation: "keySkills",
  "Vorkurs (kein Modul der PO)": "notInRegulations",
  "Wahlpflicht: Profilbildungsbereich (oder Elective Studies)": "profile",
  "Wahlpflicht: Profilbildungsbereich VWL (oder Elective Studies)": "profile",
  "Wahlpflicht: Profilbildungsbereich BWL (oder Elective Studies)": "profile",
  "Wahlpflicht: Profilbildungsbereich VWL oder BWL (oder Elective Studies)": "profile",
};
// Only the "ohne Spezialisierung" track splits its profile area into an economics (VWL) and a business (BWL) part.
const PROFILE_DISCIPLINES = {
  "Wahlpflicht: Profilbildungsbereich VWL (oder Elective Studies)": ["economics"],
  "Wahlpflicht: Profilbildungsbereich BWL (oder Elective Studies)": ["business"],
  "Wahlpflicht: Profilbildungsbereich VWL oder BWL (oder Elective Studies)": ["economics", "business"],
};
const LANGUAGES = { Deutsch: ["de"], Englisch: ["en"], "Deutsch/Englisch": ["de", "en"], "": [] };
const TERMS = { WS: ["winter"], SS: ["summer"], "WS, SS": ["winter", "summer"] };
const AREA_ID = new Map(FOCUS_AREAS.map((area) => [area.name, area.id]));
// Where the notes are empty and a primary source fills them (catalog gap "s312" explains the conflict in the handbook).
const OVERRIDES = {
  // Module handbook, description of S312 (p. 158): "Focus Area Data Science, Focus Area Elective Studies" in all tracks.
  S312: { areas: ["dataScience", "electiveStudies"], roles: { economics: "focus", ba: "focus", none: "focus" } },
  // Third-semester modules without `kurz`; the week grid cut their English titles. Same forms as Mikro I and Makro I.
  E210: { short: "Mikro II" },
  E230: { short: "Makro II" },
  S220: { short: "Quant. Methoden" },
};

function fail(message) {
  throw new Error(`build-catalog: ${message}`);
}

function lookup(table, value, what, code) {
  if (!Object.hasOwn(table, value)) fail(`${code}: unknown ${what} ${JSON.stringify(value)}`);
  return table[value];
}

function markdownFiles(folder) {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return markdownFiles(path);
    return name.endsWith(".md") ? [path] : [];
  });
}

function part(fm) {
  if (fm.gruppe === "Abschluss") return fm.code === "SQ100" ? "keySkills" : "thesis";
  return lookup(PARTS, fm.gruppe, "gruppe", fm.code);
}

function roles(fm) {
  if (OVERRIDES[fm.code]?.roles) return OVERRIDES[fm.code].roles;
  const result = {};
  for (const [track, field] of [
    ["economics", "rolle_economics"],
    ["ba", "rolle_ba"],
    ["none", "rolle_ohne"],
  ]) {
    result[track] = lookup(ROLES, fm[field], field, fm.code);
  }
  return result;
}

function moduleFrom(fm) {
  const code = fm.code;
  if (fm.typ !== "modul") fail(`${code}: typ ${fm.typ}`);
  const areas =
    OVERRIDES[code]?.areas ??
    (fm.bereiche ?? []).map((name) => AREA_ID.get(name) ?? fail(`${code}: unknown area ${name}`));
  // The template's default "Anrechnung in" is always the first listed area; the catalog keeps that order and no extra field.
  if (fm.anrechnung && areas[0] !== AREA_ID.get(fm.anrechnung)) fail(`${code}: anrechnung is not the first area`);
  const block = fm.notenblock;
  const graded = fm.benotet === true;
  const expectedBlock = !graded ? "–" : ["Schwerpunkt", "Abschluss"].includes(fm.gruppe) ? "66 %" : "34 %";
  if (block !== expectedBlock) fail(`${code}: notenblock ${block} does not follow from gruppe and benotet`);
  const short = fm.kurz ?? OVERRIDES[code]?.short;
  const module = {
    code,
    title: fm.titel,
    titleEn: fm.titel_en,
    ...(short ? { short } : {}),
    ects: fm.ects,
    part: part(fm),
    roles: roles(fm),
    ...(PROFILE_DISCIPLINES[fm.rolle_ohne] ? { profileDisciplines: PROFILE_DISCIPLINES[fm.rolle_ohne] } : {}),
    areas,
    graded,
    orientation: fm.op_modul === true,
    recommendedSemester: fm.fachsemester,
    offered: lookup(TERMS, fm.turnus, "turnus", code),
    languages: lookup(LANGUAGES, fm.sprache, "sprache", code),
    assessment: fm.pruefung,
    countsTowardDegree: fm.zusatz !== true,
  };
  if (typeof module.ects !== "number" || !Number.isInteger(module.recommendedSemester))
    fail(`${code}: ects or fachsemester`);
  return module;
}

function modelPlans(fm, modules) {
  const byCode = new Map(modules.map((m) => [m.code, m]));
  const plans = {};
  for (const plan of fm.plaene) plans[plan.id === "ohne" ? "none" : plan.id] = [];
  for (const entry of fm.eintraege) {
    const track = entry.plan === "ohne" ? "none" : entry.plan;
    const base = { studySemester: entry.fs, ects: entry.ects };
    if (entry.code) {
      const module = byCode.get(entry.code) ?? fail(`model plan: unknown module ${entry.code}`);
      if ((entry.op === true) !== module.orientation)
        fail(`model plan: OP flag of ${entry.code} differs from the module`);
      plans[track].push({ kind: "module", ...base, code: entry.code });
    } else if (entry.art === "schwerpunkt") {
      plans[track].push({ kind: "focus", ...base });
    } else if (entry.art === "profil") {
      const discipline = { "Profilbildungsbereich VWL": ["economics"], "Profilbildungsbereich BWL": ["business"] }[
        entry.titel
      ];
      plans[track].push({ kind: "profile", ...base, disciplines: discipline ?? ["economics", "business"] });
    } else fail(`model plan: unknown entry ${JSON.stringify(entry)}`);
  }
  for (const [track, entries] of Object.entries(plans)) {
    const total = entries.reduce((sum, entry) => sum + entry.ects, 0);
    if (total !== RULES.totalEcts) fail(`model plan ${track}: ${total} ECTS`);
  }
  return plans;
}

function check(modules) {
  if (modules.length !== 87) fail(`expected 87 modules, found ${modules.length}`);
  const orientation = modules
    .filter((m) => m.orientation)
    .map((m) => m.code)
    .sort();
  if (orientation.join() !== [...RULES.orientation.modules].sort().join()) fail(`orientation modules ${orientation}`);
  const keySkills = modules.find((m) => m.code === RULES.keySkills.module);
  if (!keySkills || keySkills.ects !== RULES.keySkills.maxEcts) fail("key-skills module");
}

const modules = markdownFiles(join(template, "Module"))
  .map((path) => moduleFrom(parseFrontmatter(readFileSync(path, "utf8"), path)))
  .sort((a, b) => (a.code < b.code ? -1 : 1));
check(modules);
const plan = parseFrontmatter(readFileSync(join(template, "System/Daten/Musterplan.md"), "utf8"), "Musterplan.md");

const catalog = {
  id: "ecoba-po2023",
  programme: "B.Sc. Economics and Business Administration",
  university: "Universität Tübingen",
  department: "wiwi",
  faculty: "wiso",
  sources: SOURCES,
  tracks: TRACKS,
  undecidedTrack: UNDECIDED_TRACK,
  focusAreas: FOCUS_AREAS,
  rules: RULES,
  modules,
  modelPlans: modelPlans(plan, modules),
  gaps: GAPS,
};
writeFileSync(output, `${JSON.stringify(toProgrammeCatalog(catalog), null, 2)}\n`, "utf8");
stdout.write(`wrote ${output}: ${modules.length} modules\n`);
