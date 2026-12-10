import { describe, expect, it } from "vitest";
import { noteMeta, noteTitle } from "./cardText";

/** The line as it reads: `keepParts` holds its parts together with no-break spaces and word joiners. */
const reads = (line: string) => line.split(String.fromCodePoint(0x2060)).join("").split(String.fromCodePoint(0xa0)).join(" ");

describe("a card's row", () => {
  it("shows a cloze without its gaps, and its kind under it", () => {
    expect(noteTitle({ kind: "cloze", front: "Die {{c1::Hauptstadt}} ist Berlin" })).toBe("Die Hauptstadt ist Berlin");
    expect(reads(noteMeta({ kind: "cloze", back: "" }))).toBe("Lückentext");
  });

  it("shows any other card's question, and its answer under it, after its kind when it has one", () => {
    expect(noteTitle({ kind: "basic", front: "Was ist ein Lagrange?" })).toBe("Was ist ein Lagrange?");
    expect(reads(noteMeta({ kind: "basic", back: "Ein Ansatz" }))).toBe("Ein Ansatz");
    expect(reads(noteMeta({ kind: "reversed", back: "Nachfrage" }))).toBe("beidseitig · Nachfrage");
  });
});
