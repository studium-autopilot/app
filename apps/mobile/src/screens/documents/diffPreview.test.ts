import type { DiffRun } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { diffPreview } from "./diffPreview";

const same = (text: string): DiffRun => ({ text, mark: "same" });
const added = (text: string): DiffRun => ({ text, mark: "added" });
const removed = (text: string): DiffRun => ({ text, mark: "removed" });

describe("diffPreview", () => {
  it("leads with a new sentence in full, the unchanged ones before it left out (review o3: \"… Die Vorlesung…\")", () => {
    const parts = [[same("Willkommen! Folien und Altklausuren finden Sie hier. Fragen bitte ins Forum."), added("Die Vorlesung ist ab sofort im Hörsaal 21.")]];
    expect(diffPreview(parts)).toEqual([[added("Die Vorlesung ist ab sofort im Hörsaal 21.")]]);
  });

  it("keeps the sentence a change stands in, from its start to its end", () => {
    const parts = [[same("Bitte anmelden. Die Übung am Montag"), removed("entfällt"), added("findet statt"), same("wie geplant. Danke für Ihr Verständnis.")]];
    expect(diffPreview(parts)).toEqual([[same("Die Übung am Montag"), removed("entfällt"), added("findet statt"), same("wie geplant.")]]);
  });

  it("ends with a changed sentence, the unchanged one after it left out", () => {
    const parts = [[same("Willkommen!"), added("Die Vorlesung ist ab sofort im Hörsaal 21."), same("Fragen bitte ins Forum. Danke.")]];
    expect(diffPreview(parts)).toEqual([[added("Die Vorlesung ist ab sofort im Hörsaal 21.")]]);
    const gone = [[same("Willkommen!"), removed("Die Übung entfällt."), same("Fragen bitte ins Forum.")]];
    expect(diffPreview(gone)).toEqual([[removed("Die Übung entfällt.")]]);
  });

  it("doesn't end a sentence at a date or an abbreviation, though a capital follows it", () => {
    const parts = [[same("Die Vorlesung am 12.11. z. B. im Hörsaal"), added("21")]];
    expect(diffPreview(parts)).toEqual([[same("Die Vorlesung am 12.11. z. B. im Hörsaal"), added("21")]]);
    const professor = [[same("Die Vorlesung von Prof. Müller ist im Hörsaal"), removed("9"), added("21")]];
    expect(diffPreview(professor)).toEqual(professor);
    const upload = [[same("Abgabe per Mail bzw. Upload bis"), removed("Freitag"), added("Montag"), same("(vgl. Skript S. 4). Danke.")]];
    expect(diffPreview(upload)).toEqual([[same("Abgabe per Mail bzw. Upload bis"), removed("Freitag"), added("Montag"), same("(vgl. Skript S. 4).")]]);
  });

  it("keeps a table row's other cells and a new unit whole", () => {
    const row = [[same("Mo 16.11.")], [same("Kapitel 3")], [removed("Hörsaal 9"), added("Hörsaal 21")]];
    expect(diffPreview(row)).toEqual(row);
    const paragraph = [[added("Neu: Altklausuren. Die Lösungen folgen.")]];
    expect(diffPreview(paragraph)).toEqual(paragraph);
  });
});
