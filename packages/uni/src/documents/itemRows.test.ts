import { describe, expect, it } from "vitest";
import { LISTING_VERSION } from "./reconcile";
import { createHarness, oneCourse, serve, type Harness, type PageItem } from "./testing";

const HOUR = 3_600_000;

const forum: PageItem = { ref: "1001", type: "frm", title: "Forum", description: "Fragen zur Vorlesung", props: ["Beiträge (Ungelesen): 4 (1)"] };
const joinable: PageItem = { ref: "1002", type: "grp", title: "Tutorium 1", join: true, props: ["Freie Plätze: 5"] };
const closed: PageItem = { ref: "1003", type: "grp", title: "Tutorium 2 (Anmeldung noch nicht offen)", unlinked: true };
const script: PageItem = { ref: "1004", type: "file", title: "Skript", description: "Kapitel 1 bis 3" };

const itemsOf = (h: Harness) => h.store.dump().items.map((row) => [row.id, row.type, row.title, row.url !== null, row.removedAt]);

describe("item rows", () => {
  it("keep every object a listing shows besides folders and files, in ILIAS's words", async () => {
    const h = createHarness();
    oneCourse(h, [forum, joinable, closed, script]);
    await h.sync();
    expect(itemsOf(h)).toEqual([
      ["1001", "frm", "Forum", true, null], ["1002", "grp", "Tutorium 1", true, null],
      ["1003", "grp", "Tutorium 2 (Anmeldung noch nicht offen)", false, null],
    ]);
    expect(h.store.dump().items[0]).toMatchObject({ courseId: "1000", parentId: "1000", description: "Fragen zur Vorlesung", properties: ["Beiträge (Ungelesen): 4 (1)"], position: 0 });
    // Groups the student can't enter are items, never folders the crawl opens.
    expect(h.store.dump().containers.map((row) => row.id)).toEqual(["1000"]);
    expect(h.requests.some((request) => /\b100[23]\b/.test(request.url))).toBe(false);
    expect(h.store.dump().documents[0]).toMatchObject({ description: "Kapitel 1 bis 3", properties: ["pdf", "1.2 MB", "12. Okt 2026, 09:31"] });
  });

  it("keep a page video on another host as a link, per page, and never download it", async () => {
    const h = createHarness();
    const video = (src: string) =>
      `<figure class="ilc_media_cont_MediaContainer"><video><source type="video/mp4" src="${src}" /></video><figcaption>Gastvortrag</figcaption></figure>`;
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Videos" }]);
    serve(h, "1000", "crs", [{ ref: "1100", type: "fold", title: "Videos" }], video("https://videos.example.org/gast.mp4"));
    serve(h, "1100", "fold", [], video("http://videos.example.org/gast.mp4"));
    await h.sync();
    expect(itemsOf(h)).toEqual([["mob:gast.mp4@1000", "mob", "Gastvortrag", true, null], ["mob:gast.mp4@1100", "mob", "Gastvortrag", false, null]]);
    expect(h.store.dump().items[0]?.url).toBe("https://videos.example.org/gast.mp4");
    expect(h.store.dump().documents).toEqual([]);
    expect(h.requests.some((request) => request.url.includes("videos.example.org"))).toBe(false);
  });

  it("are gone only after an ok listing without them, and new text alone is no change", async () => {
    const h = createHarness();
    oneCourse(h, [forum, joinable]);
    await h.sync();
    const root = () => h.store.dump().containers.find((row) => row.id === "1000");
    const { changedAt, intervalMs } = root() ?? {};

    serve(h, "1000", "crs", [{ ...forum, props: ["Beiträge (Ungelesen): 9 (5)"] }, joinable]);
    h.clock.advance(2 * HOUR);
    await h.sync();
    expect(h.store.dump().items[0]?.properties).toEqual(["Beiträge (Ungelesen): 9 (5)"]);
    expect(root()?.changedAt).toBe(changedAt);
    expect(root()?.intervalMs).toBeGreaterThan(intervalMs ?? 0);

    serve(h, "1000", "crs", [forum]);
    h.clock.advance(8 * 24 * HOUR);
    await h.sync();
    expect(itemsOf(h)).toEqual([["1001", "frm", "Forum", true, null], ["1002", "grp", "Tutorium 1", true, h.clock.now()]]);
    expect(root()?.changedAt).toBe(h.clock.now());
  });
});

describe("LISTING_VERSION", () => {
  it("lists every container again once after it grew", async () => {
    const h = createHarness();
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Folien" }]);
    serve(h, "1100", "fold", []);
    await h.sync();
    expect((await h.store.syncState()).listingVersion).toBe(LISTING_VERSION);
    const listed = () => h.requests.filter((request) => /ref_id=1100\b|\/fold\/1100\b/.test(request.url)).length;
    const before = listed();
    h.clock.advance(HOUR / 2);
    await h.sync();
    expect(listed()).toBe(before);

    await h.store.putSyncState({ ...(await h.store.syncState()), listingVersion: LISTING_VERSION - 1 });
    await h.sync();
    expect(listed()).toBe(before + 1);
    expect((await h.store.syncState()).listingVersion).toBe(LISTING_VERSION);
  });
});
