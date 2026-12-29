import { describe, expect, it } from "vitest";
import { DATE, FILE, script, SECOND, world } from "./tapTesting";
import { documentFiles, membershipsPage, oneCourse, pdf, serve, type PageItem } from "./testing";

const folder: PageItem = { ref: "20", type: "fold", title: "Folien" };
const renamed = { ...script, title: "Skript korrigiert" };

/**
 * The file is known but not on the device. A sync starts and waits 30 s for the page `slowPage`, the tap loads the file meanwhile,
 * and then that page says what `change` put there.
 */
async function tapDuring(
  slowPage: RegExp,
  listed: PageItem,
  change: (w: ReturnType<typeof world>) => void,
  root: readonly PageItem[] = [folder],
) {
  let slow = false;
  const w = world(root, (url) => (slow && slowPage.test(url) ? 30 * SECOND : 0));
  const { h, sync, tap } = w;
  serve(h, "20", "fold", [listed]);
  h.ilias.files.set("1001", pdf("Skript"));
  const first = sync();
  await h.pass(10 * SECOND);
  await first;
  h.clock.advance(24 * 3600 * SECOND);
  change(w);
  slow = true;
  const second = sync();
  await h.pass(5 * SECOND);
  const tapped = tap();
  await h.pass(5 * SECOND);
  expect((await tapped).kind).toBe("ok");
  await h.pass(60 * SECOND);
  await second;
  return w;
}

/** The one file is where its row says, and the next sync finds it there. */
async function inItsPlace({ h, sync, tap }: ReturnType<typeof world>) {
  const files = documentFiles(h.fs);
  expect(files).toHaveLength(1);
  const next = sync();
  await h.pass(60 * SECOND);
  expect((await next).deletedByStudent).toBe(0);
  const again = tap();
  await h.pass(SECOND);
  expect(await again).toMatchObject({ kind: "ok", path: files[0] });
  return files[0];
}

describe("a file tapped while a sync runs, which then finds it changed", () => {
  it("moves with its new name (bug: only the row did, and the file counted as deleted by the student)", async () => {
    const w = await tapDuring(/ref_id=20\b|fold\/20\b/, script, ({ h }) => serve(h, "20", "fold", [renamed]));
    expect(await inItsPlace(w)).toContain("Skript korrigiert.pdf");
  });

  it("moves along when its module is split into a folder per course (bug: it stayed behind)", async () => {
    const split = ({ h }: ReturnType<typeof world>) => {
      h.ilias.pages.set(
        "memberships",
        membershipsPage([
          { ref: "1000", type: "crs", title: "B110 Einführung in die BWL" },
          { ref: "2000", type: "crs", title: "B110 Übung zur BWL" },
        ]),
      );
      serve(h, "2000", "crs", []);
    };
    // Straight in the course: a folder in it would move as a whole, whatever is known of its files.
    const w = await tapDuring(/membership/i, script, split, [script]);
    expect((await inItsPlace(w))?.split("/")).toHaveLength(4);
  });

  it("keeps the file type its download told", async () => {
    const untyped = { ...script, props: ["60 MB", DATE] };
    const w = await tapDuring(/ref_id=20\b|fold\/20\b/, untyped, ({ h }) => {
      h.ilias.intercept = ({ url }) =>
        FILE.test(url)
          ? {
              status: 200,
              headers: { "content-disposition": 'attachment; filename="Skript.pdf"' },
              body: pdf("Skript"),
            }
          : null;
    });
    expect(w.row()?.extension).toBe("pdf");
    await inItsPlace(w);
  });

  it("goes to the upload that replaced it in ILIAS", async () => {
    const w = await tapDuring(/ref_id=20\b|fold\/20\b/, script, ({ h }) =>
      serve(h, "20", "fold", [{ ...script, ref: "1009" }]),
    );
    expect(w.row("1009")).toMatchObject({ file: "local", sha256: expect.any(String) });
    expect(documentFiles(w.h.fs)).toHaveLength(1);
  });
});

describe("a tap and a listing that write the same row at the same time", () => {
  /** Reading and writing a row take a second; the listing with the new title comes `listingMs` into the second sync. */
  async function meet(
    listingMs: number,
    tapMs: number,
    prepare: (w: ReturnType<typeof world>) => Promise<unknown> | void = () => undefined,
  ) {
    let slow = false;
    const w = world([folder], (url) => (slow && /ref_id=20\b|fold\/20\b/.test(url) ? listingMs : 0), true);
    const { h, sync, tap } = w;
    serve(h, "20", "fold", [script]);
    h.ilias.files.set("1001", pdf("Skript"));
    const first = sync();
    await h.pass(10 * SECOND);
    await first;
    await prepare(w);
    h.clock.advance(24 * 3600 * SECOND);
    serve(h, "20", "fold", [renamed]);
    slow = true;
    const second = sync();
    await h.pass(tapMs);
    const tapped = tap();
    await h.pass(60 * SECOND);
    await second;
    return { w, answer: await tapped };
  }

  it("keep both changes when the tap fails (bug: the old title came back, or the file stayed busy for minutes)", async () => {
    // The listing arrives at several moments around the tap's failure.
    for (const listingMs of [4_000, 4_400, 4_800, 5_200, 5_600, 6_000, 6_400, 6_800]) {
      const { w, answer } = await meet(listingMs, 3_000, ({ h }) => void h.ilias.files.delete("1001"));
      expect(answer.kind).toBe("failed");
      expect(w.row(), String(listingMs)).toMatchObject({ title: renamed.title, file: "remote", failures: 1 });
    }
  });

  it("keep both changes when the tap brings back a file the student deleted", async () => {
    for (const listingMs of [2_200, 2_600, 2_900, 3_400, 4_200]) {
      const { w, answer } = await meet(listingMs, 3_000, async ({ h, sync, tap }) => {
        const loaded = tap();
        await h.pass(20 * SECOND);
        await loaded;
        for (const path of documentFiles(h.fs)) await h.fs.remove(path);
        const noticed = sync();
        await h.pass(30 * SECOND);
        expect((await noticed).deletedByStudent).toBe(1);
      });
      expect(answer.kind, String(listingMs)).toBe("ok");
      expect(w.row(), String(listingMs)).toMatchObject({ title: renamed.title, file: "local", deletedAt: null });
      expect(documentFiles(w.h.fs)).toEqual([expect.stringContaining("Skript korrigiert.pdf")]);
    }
  });
});

it("a tap waits for the sync that starts the same file while the tap asks for the video's page (bug: nothing happened)", async () => {
  const VIDEO = /video0000000002\.mp4/;
  let pageMs = 0;
  const w = world([folder], (url) => (VIDEO.test(url) ? 20 * SECOND : /fold\/20\b|ref_id=20\b/.test(url) ? pageMs : 0));
  const { h, sync, tap } = w;
  const player = `<figure class="ilc_media_cont_MediaContainer"><div class="ilc_Mob"><video class="il-video-player ilPageVideo" controls="controls"><source type="video/mp4" src="https://ovidius.uni-tuebingen.de/deliver.php/BEISPIELTOKEN0002/-/video0000000002.mp4" /></video></div><figcaption><div class="ilc_media_caption_MediaCaption">Lösungsweg</div></figcaption></figure>`;
  serve(h, "20", "fold", [], player);
  const first = sync();
  await h.pass(30 * SECOND);
  await first;
  const video = h.store.dump().documents.find((row) => row.type === "mob");
  if (!video) throw new Error("fixture: no page video");
  expect(video.file).toBe("remote");
  h.ilias.files.set("video0000000002.mp4", "page video bytes");
  h.clock.advance(24 * 3600 * SECOND);
  pageMs = 2 * SECOND;
  const second = sync();
  await h.pass(1.5 * SECOND);
  const tapped = tap(video.id);
  await h.pass(60 * SECOND);
  await second;
  expect((await tapped).kind).toBe("ok");
  expect(h.requests.filter((request) => VIDEO.test(request.url))).toHaveLength(2);
});
