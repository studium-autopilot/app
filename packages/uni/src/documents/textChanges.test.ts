import { describe, expect, it } from "vitest";
import { documentsView } from "./queries";
import { markChangesSeen } from "./textChanges";
import { createHarness, oneCourse, serve, type Harness, type PageItem } from "./testing";

const DAY = 24 * 3600_000;
const text = (p: string) => `<p class="ilc_Paragraph ilc_text_block_Standard">${p}</p>`;

async function synced(items: PageItem[] = []): Promise<Harness> {
  const h = createHarness();
  oneCourse(h, []);
  serve(
    h,
    "1000",
    "crs",
    [{ ref: "1100", type: "fold", title: "Übungen", description: "Blätter jede Woche" }, ...items],
    text("Hörsaal 9."),
  );
  serve(h, "1100", "fold", [], text("Abgabe freitags."));
  await h.sync();
  return h;
}

describe("text changes and new items", () => {
  it("records nothing on first sync, tracks edited page/description/new items with word diffs, and clears on markChangesSeen", async () => {
    const h = await synced([{ ref: "1002", type: "frm", title: "Forum", props: ["Beiträge (Ungelesen): 0 (0)"] }]);
    expect(await h.store.changes()).toEqual([]);

    h.clock.advance(2 * DAY);
    serve(
      h,
      "1000",
      "crs",
      [
        { ref: "1100", type: "fold", title: "Übungen", description: "Blätter alle 2 Wochen" },
        { ref: "1002", type: "frm", title: "Forum", props: ["Beiträge (Ungelesen): 3 (3)"] },
        { ref: "1001", type: "tst", title: "Zwischentest 1" },
      ],
      text("Hörsaal 21."),
    );
    serve(h, "1100", "fold", [], text("Abgabe donnerstags."));
    await h.sync();

    const view = await documentsView(h.store);
    expect(view.changes.map((c) => c.id).sort()).toEqual(["description:1100", "new:1001", "page:1000", "page:1100"]);
    expect(view.pageChanges.get("1100")?.units.map((u) => u.parts)).toEqual([
      [
        [
          { text: "Abgabe", mark: "same" },
          { text: "freitags.", mark: "removed" },
          { text: "donnerstags.", mark: "added" },
        ],
      ],
    ]);

    await markChangesSeen(
      h.store,
      view.changes.map((c) => c.id),
    );
    expect((await documentsView(h.store)).changes).toEqual([]);
  });
});
