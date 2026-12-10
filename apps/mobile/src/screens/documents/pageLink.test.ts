import { describe, expect, it } from "vitest";
import type { FolderContents, FolderRow } from "../../state/documents";
import { typeset } from "../../ui/typeset";
import { linkDestination, linkName, WHOLE_LINK } from "./pageLink";

describe("linkName", () => {
  it("keeps a short link whole, a long word in it unhyphenated, and lets a long one break as set", () => {
    expect(linkName(typeset("Aufzeichnung"))).toBe("Aufzeichnung");
    expect(linkName(typeset("Blatt 11"))).toBe("Blatt 11");
    const long = typeset("Vorlesungsaufzeichnungen im Sommer");
    expect(linkName(long)).toBe(long);
    expect(long).toContain("­");
  });

  it("keeps the soft hyphens of a link too long for a phone's line at 2×, so it breaks with a hyphen and not mid-word", () => {
    const recording = typeset("Vorlesungsaufzeichnung");
    expect(recording).toContain("­");
    expect(linkName(recording)).toBe(recording);
    // Without its soft hyphens 24 letters: no-break spaces would have glued it into one piece wider than that line.
    const extra = typeset("Zusatzmaterialien Teil 2");
    expect(linkName(extra)).toBe(extra);
    expect(linkName(typeset("Video: Aufzeichnung"))).toBe("Video: Aufzeichnung");
    // A meta line ("Diese Woche") holds it whole.
    expect(linkName(recording, WHOLE_LINK.meta)).toBe("Vorlesungsaufzeichnung");
  });
});

const SHEETS = { id: "5310121", title: "Übungsblätter", moduleCode: "S100" } as FolderRow;
const folder = (id: string) => (id === SHEETS.id ? ({ folder: SHEETS } as FolderContents) : null);
const ILIAS = "https://ovidius.uni-tuebingen.de";

describe("linkDestination", () => {
  it("opens an ILIAS folder the app shows on its own screen", () => {
    expect(linkDestination({ kind: "ilias", url: `${ILIAS}/goto.php/fold/5310121`, refId: "5310121" }, folder)).toEqual({ kind: "folder", row: SHEETS });
  });

  it("opens a mail address as a new mail to it, never sent on its own", () => {
    expect(linkDestination({ kind: "mail", address: "tutorium@example.org" }, folder)).toEqual({ kind: "mail", to: "tutorium@example.org" });
  });

  it("opens everything else in the browser: the web, ILIAS pages without a ref id or of objects the app doesn't show", () => {
    expect(linkDestination({ kind: "web", url: "https://timms.example.org/tp/s100-2" }, folder))
      .toEqual({ kind: "browser", url: "https://timms.example.org/tp/s100-2" });
    expect(linkDestination({ kind: "ilias", url: `${ILIAS}/goto.php/tst/2000390`, refId: "2000390" }, folder))
      .toEqual({ kind: "browser", url: `${ILIAS}/goto.php/tst/2000390` });
    expect(linkDestination({ kind: "ilias", url: `${ILIAS}/ilias.php?baseClass=ilDashboardGUI`, refId: null }, folder))
      .toEqual({ kind: "browser", url: `${ILIAS}/ilias.php?baseClass=ilDashboardGUI` });
  });
});
