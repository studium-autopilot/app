import { describe, expect, it } from "vitest";
import { authorsOf } from "./literatureAuthors";

describe("who wrote a work, for the closed Literatur row", () => {
  it("takes the names before the year", () => {
    expect(authorsOf("Fahrmeir, Künstler, Pigeot, Tutz (2023): Statistik, 9. Auflage, Springer")).toBe("Fahrmeir, Künstler, Pigeot, Tutz");
  });

  it("takes the names before the title where there is no year (review 13.11.: B110's works stood whole, 230 characters)", () => {
    expect(authorsOf("Wöhe, Döring, Brösel: Einführung in die Allgemeine Betriebswirtschaftslehre, 28. Auflage, Vahlen")).toBe("Wöhe, Döring, Brösel");
    expect(authorsOf("Sydsæter, Hammond: Mathematik für Wirtschaftswissenschaftler, Pearson Studium (2., 3., 4. oder 5. Auflage)")).toBe("Sydsæter, Hammond");
  });

  it("keeps a citation that names no one apart", () => {
    expect(authorsOf("Skript zur Vorlesung")).toBe("Skript zur Vorlesung");
  });
});
