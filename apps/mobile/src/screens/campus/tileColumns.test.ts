import { campusDirectory, PROGRAMMES } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { linkSymbol } from "./tileColumns";

describe("linkSymbol", () => {
  it("preserves exact WiWi and university-wide symbol mappings", () => {
    expect(linkSymbol("alma")).toBe("building.columns");
    expect(linkSymbol("fachbibliothek")).toBe("book");
    expect(linkSymbol("studienbeginn-bachelor")).toBe("flag");
    expect(linkSymbol("faq-master")).toBe("questionmark.circle");
    expect(linkSymbol("downloads-bachelor")).toBe("doc.text");
    expect(linkSymbol("pruefungsamt-fachbereich")).toBe("calendar");
    expect(linkSymbol("aktuelles")).toBe("newspaper");
  });

  it("maps every bundled programme's study links and portals to a specific symbol", () => {
    const unmapped = new Set<string>();
    for (const programme of PROGRAMMES) {
      const directory = campusDirectory(programme.id);
      for (const entry of [...directory.links, ...directory.portals]) {
        if (linkSymbol(entry.id) === "safari") unmapped.add(entry.id);
      }
    }
    expect([...unmapped]).toEqual([]);
  });

  it("falls back to safari for unknown link IDs", () => {
    expect(linkSymbol("unknown-custom-page")).toBe("safari");
  });
});
