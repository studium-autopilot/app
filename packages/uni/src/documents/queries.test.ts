import { describe, expect, it } from "vitest";
import { documentsView, markFolderSeen, markSeen } from "./queries";
import {
  B110_FOLDER,
  containerPage,
  createHarness,
  entryName,
  oneCourse,
  pdf,
  serve,
  viewModules,
  viewNew,
  viewRows,
  type PageItem,
} from "./testing";

const file = (ref: string, title: string): PageItem => ({ ref, type: "file", title });

describe("documentsView and seen state", () => {
  it("shows unreadable folders, pending folders, items and page text without marking pending as empty", async () => {
    const h = createHarness();
    oneCourse(h, [
      { ref: "1100", type: "fold", title: "Neu gestaltet" },
      { ref: "1200", type: "copa", title: "Infos" },
      { ref: "1300", type: "fold", title: "Wartend" },
      { ref: "1001", type: "frm", title: "Forum", props: ["Beiträge (Ungelesen): 4 (1)"] },
    ]);
    h.ilias.pages.set(
      "1100",
      containerPage("1100", "fold", [file("1101", "Blatt")])
        .split("il_ContainerItemTitle")
        .join("c-title"),
    );
    serve(h, "1200", "copa", [], '<p class="ilc_Paragraph ilc_text_block_Standard">Bitte lesen.</p>');
    h.ilias.intercept = (r) => (/ref_id=1300\b/.test(r.url) ? { status: 503, body: "" } : null);
    await h.sync();

    const view = await documentsView(h.store);
    const rows = view.folders.get("module:B110") ?? [];
    expect(rows.map((r) => [r.kind, entryName(r), r.kind === "folder" && [r.empty, r.pending, r.unreadable]])).toEqual([
      ["folder", "Neu gestaltet", [false, false, true]],
      ["folder", "Infos", [false, false, false]],
      ["folder", "Wartend", [false, true, false]],
      ["item", "Forum", false],
    ]);
    expect(view.modules[0]?.pending).toBe(true);
    expect(view.pages.get("1200")).toEqual([{ kind: "paragraph", lines: ["Bitte lesen."] }]);
  });

  it("lists new files newest first, marks seen, and keeps removed files visible while on disk", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Eins")]);
    h.ilias.files.set("1001", pdf("eins"));
    await h.sync();
    oneCourse(h, [file("1001", "Eins"), file("1002", "Zwei")]);
    h.ilias.files.set("1002", pdf("zwei"));
    h.clock.advance(60_000);
    await h.sync();
    expect((await viewNew(h.store)).map((v) => [v.id, v.path])).toEqual([
      ["1002", `${B110_FOLDER}/B110 Zwei.pdf`],
      ["1001", `${B110_FOLDER}/B110 Eins.pdf`],
    ]);
    expect(await markSeen(h.store, ["1002"], h.clock)).toBe(1);
    expect(await markFolderSeen(h.store, "module:B110", h.clock)).toBe(2);
    expect(await viewNew(h.store)).toEqual([]);
    expect((await viewModules(h.store))[0]?.newDocuments).toBe(0);

    oneCourse(h, []);
    h.clock.advance(60_000);
    await h.sync();
    expect(
      (await viewRows(h.store, "module:B110")).map((r) => [entryName(r), r.kind === "document" && r.removed]),
    ).toEqual([
      ["B110 Eins.pdf", true],
      ["B110 Zwei.pdf", true],
    ]);
  });
});
