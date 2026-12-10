import { describe, expect, it } from "vitest";
import { fullDescription, ownListingDescription } from "./description";
import { PAGE_DESCRIPTIONS_SINCE } from "./reconcile";
import { createHarness, oneCourse, serve, viewRows, type Harness } from "./testing";

const DAY = 24 * 3600_000;
const FULL = "Die Anmeldung zu den Tutorien läuft über die Gruppen unten. Plätze werden in der Reihenfolge der Anmeldung vergeben, "
  + "wer keinen bekommt, schreibt bis Freitag an das Sekretariat.";
/** ILIAS's list text: the first 125 characters, cut with "…". */
const CUT = `${FULL.slice(0, 125)}…`;
const changes = async (h: Harness) => (await h.store.changes()).map((row) => [row.id, row.before]);
const folderRow = async (h: Harness) => (await h.store.containers()).find((row) => row.id === "1100");

/** One course whose folder "Tutorien" (1100) shows `list` in the course's list and `page` under its own title. */
function serveFolder(h: Harness, list: string, page: string) {
  oneCourse(h, [{ ref: "1100", type: "fold", title: "Tutorien", description: list }]);
  serve(h, "1100", "fold", [], "", page);
}

async function synced(list = CUT, page = FULL) {
  const h = createHarness();
  serveFolder(h, list, page);
  await h.sync();
  return h;
}

describe("fullDescription", () => {
  it("takes the page's text when the list text is a cut of it or the same, else the list text", () => {
    expect(fullDescription(CUT, FULL)).toBe(FULL);
    expect(fullDescription(`${FULL.slice(0, 40)} ...`, FULL)).toBe(FULL);
    expect(fullDescription(FULL, `${FULL}\n`)).toBe(`${FULL}\n`);
    expect(fullDescription("", FULL)).toBe(FULL);
    expect(fullDescription("Ganz anders…", FULL)).toBe("Ganz anders…");
    expect(fullDescription(CUT, "")).toBe(CUT);
  });

  it("after the own listing follows a page edited past the cut, and keeps the row's text while the page shows none", () => {
    expect(ownListingDescription({ description: FULL, pageDescription: FULL }, `${FULL} Neu.`)).toBe(`${FULL} Neu.`);
    expect(ownListingDescription({ description: CUT, pageDescription: "" }, FULL)).toBe(FULL);
    expect(ownListingDescription({ description: CUT, pageDescription: "" }, "")).toBe(CUT);
    expect(ownListingDescription({ description: "Ganz anders", pageDescription: FULL }, FULL)).toBe("Ganz anders");
  });
});

describe("a folder's description in full", () => {
  it("keeps the full text from the folder's own page, also when the course is listed again after it", async () => {
    const h = await synced();
    expect(await folderRow(h)).toMatchObject({ description: FULL, pageDescription: FULL });
    for (let run = 0; run < 3; run++) {
      h.clock.advance(8 * DAY);
      await h.sync();
      expect((await folderRow(h))?.description).toBe(FULL);
    }
    expect((await viewRows(h.store, "module:B110")).find((row) => row.id === "1100")).toMatchObject({ description: FULL, change: null });
    expect(await changes(h)).toEqual([]);
  });

  it("keeps ILIAS's list text when the page shows no description or another one", async () => {
    expect((await folderRow(await synced(CUT, "")))?.description).toBe(CUT);
    const h = await synced("Ganz anders", FULL);
    h.clock.advance(8 * DAY);
    await h.sync();
    expect(await folderRow(h)).toMatchObject({ description: "Ganz anders", pageDescription: FULL });
    expect(await changes(h)).toEqual([]);
  });

  it("takes the full text as the baseline after a listing that kept only the cut, never as an edit", async () => {
    const h = await synced();
    for (const row of await h.store.containers()) {
      await h.store.putContainer({ ...row, description: row.id === "1100" ? CUT : row.description, pageDescription: "", listingVersion: PAGE_DESCRIPTIONS_SINCE - 1 });
    }
    await h.store.putSyncState({ ...(await h.store.syncState()), listingVersion: PAGE_DESCRIPTIONS_SINCE - 1 });
    await h.sync();
    expect((await folderRow(h))?.description).toBe(FULL);
    expect(await changes(h)).toEqual([]);
  });

  it("records an edit of the full text, also one past the cut the list text doesn't show", async () => {
    const h = await synced();
    h.clock.advance(8 * DAY);
    serveFolder(h, CUT, `${FULL} Neu: auch per Mail.`);
    await h.sync();
    expect((await folderRow(h))?.description).toBe(`${FULL} Neu: auch per Mail.`);
    expect(await changes(h)).toEqual([["description:1100", FULL]]);
  });
});
