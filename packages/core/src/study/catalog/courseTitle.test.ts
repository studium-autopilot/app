/**
 * Law's courses by title. The titles are those of Alma's public catalogue for SS 2026 and WS 2026/27, the real names the faculty
 * gives its courses; what a teacher calls the same course in ILIAS isn't public, so the variants below are invented.
 */
import { describe, expect, it } from "vitest";
import { moduleNamedBy } from "./courseTitle";
import { catalogModuleInText } from "./lookup";
import { bundledCatalog } from "./registry";

const law = bundledCatalog("stex-rechtswissenschaft-po2019");
const codeOf = (title: string) => catalogModuleInText(law, title)?.code ?? null;

describe("law's courses by title", () => {
  it.each([
    ["Grundkurs Zivilrecht I", "GK ZR I"],
    ["Grundkurs Zivilrecht II mit Übung für Anfänger", "ÜA ZR"],
    ["Grundkurs Strafrecht I: Allgemeiner Teil", "GK StR I"],
    [
      "Grundkurs Strafrecht II: Besonderer Teil 1: Delikte gegen höchstpersönliche und überindividuelle Rechtsgüter",
      "GK StR BT 1",
    ],
    ["Grundkurs Strafrecht II: Besonderer Teil 2: Eigentums- und Vermögensdelikte", "GK StR BT 2"],
    ["Grundkurs Öffentliches Recht I: Staatsorganisationsrecht ", "GK ÖR I"],
    ["Fallbesprechung zum Grundkurs Zivilrecht I", "FB ZR I"],
    ["Fallbesprechung zum Grundkurs Zivilrecht II", "FB ZR II"],
    ["Fallbesprechung zum Grundkurs Strafrecht II Besonderer Teil 2", "FB StR II"],
    ["Fallbesprechung Sachenrecht", "V SachenR"],
    ["Übung im Strafrecht für Anfänger", "ÜA StR"],
    ["Übung im Zivilrecht für Fortgeschrittene", "ÜF ZR"],
    ["Strafprozessrecht einschließlich Gerichtsverfassungsrecht", "V StrafProzR"],
    ["Europarecht I: Europäisches Verfassungsrecht", "V EuropaR I"],
    ["Zivilprozessrecht II: Zwangsvollstreckungsrecht", "V ZPR II"],
    ["Examinatorium Zivilrecht: Sachenrecht", "Ex ZR"],
    ["Examinatorium Zivilrecht: Schuldrecht (Gesetzliche Schuldverhältnisse)", "Ex SchuldR"],
    [
      "Examinatorium Öffentliches Recht II: Allgemeines Verwaltungsrecht, Polizeirecht, Baurecht, Kommunalrecht, Staatshaftungsrecht",
      "Ex ÖR II",
    ],
    ["Seminar: Lehrstuhl Prof. Muster", "Sem-Schein"],
    // The Schwerpunkt's
    ["Gesellschaftsrecht I: Grundlagen, Personengesellschaften, Grundzüge des GmbH-Rechts", "V GesR I"],
    ["Kolloquium zur Praxis des Unternehmensrechts", "Koll UntR"],
    [
      "Sozialversicherungsrecht II: – Recht der gesetzlichen Unfall-, Arbeitslosen- und Rentenversicherung",
      "V SozVersR II",
    ],
    ["SPW Der Kündigungsschutzprozess: Vertiefung im Kündigungsschutz- und Arbeitsprozessrecht", "V KündSchutz"],
    ["Geistiges Eigentum: Gewerblicher Rechtsschutz (Marken-, Patent- und Designrecht)", "V GewRS"],
    ["Fallbesprechung Römisches Personen‐ und Erbrecht", "FB RömPersErbR"],
    ["Seminar zur neueren Rechtsgeschichte und juristischen Zeitgeschichte", "Sem NRGesch"],
    ["Völkerrecht I + II: Allgemeines Völkerrecht und institutionelles Völkerrecht", "V VölkerR I"],
    ["Umweltrecht I: Allgemeine Lehren und Immissionsschutzrecht", "V UmweltR I"],
    ["Steuerrecht IX: Finanzverfassungsrecht (nach Angebot)", "V SteuerR IX"],
    ["Jugendstrafrecht (mit Bezügen zum Jugendhilferecht und Familienrecht)", "V JugendStrR"],
    ["Wirtschaftsstrafrecht II (Besonderer Teil)", "V WirtStrR II"],
  ])("finds %s", (title, code) => {
    expect(codeOf(title)).toBe(code);
  });

  it.each([
    "Examinatorium im Familienrecht",
    "Examinatorium im Strafprozessrecht",
    "Examinatorium im Öffentlichen Recht - Vertiefung",
    "Seminar im Kartellrecht",
    "Examenskolloquium",
    "Proseminar zur Digestenexegese",
    "Kirchenrecht",
    "VL-KR || Kirchliches Verfassungsrecht",
    "Steuerrecht X: Internationales und Europäisches Steuerrecht",
    "Finanzverfassungsrechtliche Grundlagen des Steuerrechts",
    "Migrationsrecht II",
    "Seitenwechsel: Praktische Einblicke in den Strafvollzug",
    "Moot Court Strafrecht",
  ])("leaves %s unassigned", (title) => {
    expect(codeOf(title)).toBeNull();
  });

  it.each([
    ["Sachenrecht (WS 2026/27)", "V SachenR"],
    ["WiSe 26/27 Sachenrecht", "V SachenR"],
    ["Vorlesung Sachenrecht", "V SachenR"],
    ["Sachenrecht - Vorlesung", "V SachenR"],
    ["Prof. Dr. Muster: Sachenrecht", "V SachenR"],
    ["Sachenrecht, Prof. Dr. Muster", "V SachenR"],
    ["Fallbesprechung zum Grundkurs Zivilrecht I, Gruppe 3", "FB ZR I"],
  ])("reads past semester, group and teacher in %s", (title, code) => {
    expect(codeOf(title)).toBe(code);
  });

  it.each([
    "Sachenrecht (Tutorium)",
    "Sachenrecht: Klausurenkurs",
    "Sachenrecht für Nebenfachstudierende",
    "Familienrecht - Erbrecht",
    "Zivilprozessrecht I und II",
    "Arbeitsrecht",
    "Grundkurs Strafrecht II",
    "Lerngruppe Sachenrecht",
    "Seminar",
  ])("doesn't guess at %s", (title) => {
    expect(codeOf(title)).toBeNull();
  });

  it("goes by titles only where the faculty prints no codes", () => {
    const eco = bundledCatalog("ecoba-po2023");
    const named = eco.modules.find((module) => module.title.length > 12);
    expect(named && catalogModuleInText(eco, named.title)).toBeNull();
  });

  it("names none where two modules share the name", () => {
    const twice = { ...law, modules: [...law.modules, { ...law.modules[0]!, code: "V Twin", title: "Sachenrecht" }] };
    expect(moduleNamedBy(law, "Sachenrecht")).not.toBeNull();
    expect(moduleNamedBy(twice, "Sachenrecht")).toBeNull();
  });

  it("names every module by its own title, except the one that is only a kind of course", () => {
    const lost = law.modules.filter((module) => codeOf(module.title) !== module.code).map((module) => module.code);
    expect(lost).toEqual(["Sem-Schein"]);
  });
});
