import { describe, expect, it } from "vitest";
import { mirrorCandidates } from "./mirrorManifest";
import { documentsView, markSeen } from "./queries";
import { recoverAfterRestore, recoverDownloads } from "./localFiles";
import { finishMove, relocateDocument, setMoving } from "./relocate";
import { searchDocuments, updateSearchIndex } from "./search";
import { DATE, FILE, script, SECOND, world } from "./tapTesting";
import { createMemorySearchIndex, documentFiles, membershipsPage, pdf, serve, type PageItem } from "./testing";
import { documentPath, loadTree, takenNames } from "./tree";
import type { DocumentRow } from "./types";

const HOUR = 3600 * SECOND;
const NEW_DATE = "19. Okt 2026, 09:31";
const V1 = pdf("Titel", "Grenzkosten");
const V2 = pdf("Titel", "Grenzerlös");
const folder: PageItem = { ref: "20", type: "fold", title: "Folien" };
/** The new upload, too big for a sync: only a tap loads it. */
const update: PageItem = { ...script, props: ["pdf", "60 MB", NEW_DATE] };
const renamed: PageItem = { ...update, title: "Skript korrigiert" };

type World = ReturnType<typeof world>;

/**
 * The first version is on the device and seen, ILIAS lists a newer one, and a tap loads it for 20 s. `meanwhile` runs a second
 * into that.
 */
async function reload(meanwhile: (w: World) => Promise<void> | void, root: readonly PageItem[] = [folder]) {
  let fileMs = 0;
  const w = world(root, (url) => (FILE.test(url) ? fileMs : 0));
  const { h, sync, tap } = w;
  const list = (item: PageItem) =>
    root === inCourse ? serve(h, "1000", "crs", [item]) : serve(h, "20", "fold", [item]);
  const synced = async () => {
    h.clock.advance(24 * HOUR);
    const run = sync();
    await h.pass(10 * SECOND);
    return run;
  };
  list(script);
  h.ilias.files.set("1001", V1);
  await synced();
  const first = tap();
  await h.pass(SECOND);
  await first;
  await markSeen(h.store, ["1001"], h.clock);
  list(update);
  await synced();
  h.ilias.files.set("1001", V2);
  h.clock.advance(24 * HOUR);
  fileMs = 20 * SECOND;
  const tapped = tap();
  await h.pass(SECOND);
  expect(w.row()).toMatchObject({ file: "downloading", sha256: expect.any(String) });
  await meanwhile(w);
  await h.pass(60 * SECOND);
  return { w, answer: await tapped, synced };
}
/** Straight in the course: a folder in it would move as a whole, whatever is known of its files. */
const inCourse: readonly PageItem[] = [script];

const syncNow = async ({ h, sync }: World) => {
  const run = sync();
  await h.pass(10 * SECOND);
  await run;
};
const lists =
  (item: PageItem, fails = false) =>
  async (w: World) => {
    serve(w.h, "20", "fold", [item]);
    if (fails) w.h.ilias.files.delete("1001");
    await syncNow(w);
  };
const splits =
  (fails = false) =>
  async (w: World) => {
    w.h.ilias.pages.set(
      "memberships",
      membershipsPage([
        { ref: "1000", type: "crs", title: "B110 Einführung in die BWL" },
        { ref: "2000", type: "crs", title: "B110 Übung zur BWL" },
      ]),
    );
    serve(w.h, "2000", "crs", []);
    if (fails) w.h.ilias.files.delete("1001");
    await syncNow(w);
  };

/** The one file is where its row says, and no sync takes it for one the student deleted. */
async function inItsPlace({ w, synced }: Awaited<ReturnType<typeof reload>>, content: string, id = "1001") {
  const tree = await loadTree(w.h.store);
  expect(documentFiles(w.h.fs)).toEqual([documentPath(tree, id)]);
  expect(w.h.fs.files.get(documentFiles(w.h.fs)[0] ?? "")).toBe(content);
  expect((await synced()).deletedByStudent).toBe(0);
  expect(w.row(id)).toMatchObject({ deletedAt: null, sha256: expect.any(String) });
  return documentFiles(w.h.fs)[0];
}

describe("a file on the device whose newer version loads while its listing changes", () => {
  it("moves with its new name also when that load fails (bug: left behind, it counted as deleted by the student)", async () => {
    const after = await reload(lists(renamed, true));
    expect(after.answer.kind).toBe("failed");
    expect(await inItsPlace(after, V1)).toContain("Skript korrigiert.pdf");
  });

  it("is replaced under its new name, with the pages that changed (bug: two files, compared with nothing)", async () => {
    const after = await reload(lists(renamed));
    expect(after.answer).toMatchObject({
      kind: "ok",
      newVersion: { changedPages: [{ from: 2, to: 2 }], removedPages: 0 },
    });
    expect(await inItsPlace(after, V2)).toContain("Skript korrigiert.pdf");
  });

  it("moves along when its module is split into a folder per course", async () => {
    for (const fails of [true, false]) {
      const after = await reload(splits(fails), inCourse);
      expect((await inItsPlace(after, fails ? V1 : V2))?.split("/")).toHaveLength(4);
    }
  });

  it("goes to the upload that replaced it in ILIAS (bug: that one came as a second copy)", async () => {
    const after = await reload(lists({ ...update, ref: "1009" }));
    const [path] = documentFiles(after.w.h.fs);
    after.w.h.ilias.files.set("1009", V2);
    const tapped = after.w.tap("1009");
    await after.w.h.pass(30 * SECOND);
    expect(await tapped).toMatchObject({ kind: "ok", path });
    await inItsPlace(after, V2, "1009");
  });

  it("stays the student's when they changed it meanwhile, and stays deleted when they deleted it", async () => {
    const edited = pdf("Titel", "Grenzkosten mit Notizen");
    const change = (to: string | null) => async (w: World) => {
      const [path = ""] = documentFiles(w.h.fs);
      if (to === null) await w.h.fs.remove(path);
      else w.h.fs.edit(path, to);
      await lists(renamed, to === null)(w);
    };
    const kept = await reload(change(edited));
    const files = documentFiles(kept.w.h.fs);
    expect(files.map((path) => kept.w.h.fs.files.get(path)).sort()).toEqual([edited, V2].sort());
    expect((await kept.synced()).deletedByStudent).toBe(0);

    const gone = await reload(change(null));
    expect(documentFiles(gone.w.h.fs)).toEqual([]);
    expect((await gone.synced()).deletedByStudent).toBe(1);
  });

  it.each([
    ["the same file", V1, false],
    ["a newer one", V2, false],
    ["a newer one, and another device had moved it already", V2, true],
  ])(
    "goes back where its row says when the database refuses the new one, and %s loads (bug: it was lost there)",
    async (_, loaded, moved) => {
      const after = await reload(async ({ h }) => {
        h.ilias.files.set("1001", loaded);
        const [path = ""] = documentFiles(h.fs);
        if (moved) h.fs.edit(path.replace(/[^/]+$/, "B110 Neu.pdf"), V1);
        const put = h.store.putDocument;
        h.store.putDocument = async () => {
          h.store.putDocument = put;
          throw new Error("database or disk is full");
        };
        const deps = { fs: h.fs, store: h.store, tree: await loadTree(h.store) };
        expect(await relocateDocument(deps, "1001", { name: "B110 Neu.pdf" })).toBeNull();
        expect(documentFiles(h.fs)).toEqual([path]);
        expect((await h.store.syncState()).moving).toBeNull();
      });
      await inItsPlace(after, loaded);
    },
  );

  it("stays at its new place when only the note of the finished move can't be cleared (bug: it went back without its row)", async () => {
    const after = await reload(async ({ h }) => {
      const update = h.store.updateSyncState;
      h.store.updateSyncState = async (change) => {
        if (change(await h.store.syncState()).moving) return update(change);
        h.store.updateSyncState = update;
        throw new Error("database or disk is full");
      };
      const deps = { fs: h.fs, store: h.store, tree: await loadTree(h.store) };
      expect(await relocateDocument(deps, "1001", { name: "B110 Neu.pdf" })).toMatchObject({ name: "B110 Neu.pdf" });
      expect(documentFiles(h.fs)).toEqual([expect.stringContaining("B110 Neu.pdf")]);
    });
    await inItsPlace(after, V2);
  });

  it("stays in the search, the student's mirror and the versions they have seen", async () => {
    await reload(async ({ h }) => {
      const index = createMemorySearchIndex();
      const { store, pageTexts, clock } = h;
      await updateSearchIndex({ store, index, pageTexts, clock, budgetMs: 60_000, tried: new Set() });
      expect(await searchDocuments(h.store, index, "Grenzkosten")).toMatchObject({ hits: [{ documentId: "1001" }] });
      expect((await mirrorCandidates(h.store)).map((file) => file.id)).toEqual(["1001"]);
      const sha = h.store.dump().documents.find((row) => row.id === "1001")?.sha256;
      await h.store.putState({ id: "1001", seenAt: null, seenSha: null, newVersion: null, updatedAt: 0 });
      await markSeen(h.store, ["1001"], h.clock);
      expect((await h.store.state("1001"))?.seenSha).toBe(sha);
    });
  });
});

it("a page video tapped beside a sync that loads a newer file of its folder moves that file with its new name", async () => {
  const small = (item: PageItem, date: string) => ({ ...item, props: ["pdf", "1 MB", date] });
  const player = `<figure class="ilc_media_cont_MediaContainer"><div class="ilc_Mob"><video class="il-video-player ilPageVideo" controls="controls"><source type="video/mp4" src="https://ovidius.uni-tuebingen.de/deliver.php/BEISPIELTOKEN0002/-/video0000000002.mp4" /></video></div><figcaption><div class="ilc_media_caption_MediaCaption">Lösungsweg</div></figcaption></figure>`;
  let fileMs = 0;
  const w = world([folder], (url) => (FILE.test(url) ? fileMs : 0));
  const { h, sync, tap, row } = w;
  serve(h, "20", "fold", [small(script, DATE)], player);
  h.ilias.files.set("1001", V1);
  await syncNow(w);
  const video = h.store.dump().documents.find((document) => document.type === "mob");
  if (!video) throw new Error("fixture: no page video");
  h.clock.advance(24 * HOUR);
  fileMs = 20 * SECOND;
  serve(h, "20", "fold", [small(script, NEW_DATE)], player);
  const second = sync();
  await h.pass(5 * SECOND);
  expect(row()?.file).toBe("downloading");
  // The new upload loads but is refused in the end, and the page the video's tap reads has a new title for it.
  h.ilias.files.delete("1001");
  serve(h, "20", "fold", [small(renamed, NEW_DATE)], player);
  h.ilias.files.set("video0000000002.mp4", "page video bytes");
  const tapped = tap(video.id);
  await h.pass(60 * SECOND);
  await second;
  expect((await tapped).kind).toBe("ok");
  h.clock.advance(HOUR);
  const next = sync();
  await h.pass(60 * SECOND);
  expect((await next).deletedByStudent).toBe(0);
  expect(documentFiles(h.fs).filter((path) => path.endsWith(".pdf"))).toEqual([
    expect.stringContaining("Skript korrigiert.pdf"),
  ]);
});

it("a file moved while it loaded is no longer loading after the app was killed in that move (bug: busy for minutes)", async () => {
  // On the next start, also of a restored app that no longer expects its files.
  for (const restored of [false, true])
    await reload(async ({ h }) => {
      const tree = await loadTree(h.store);
      const put = h.store.putDocument;
      // Killed once the file has moved, before its row is written.
      h.store.putDocument = () => new Promise<never>(() => undefined);
      void relocateDocument({ fs: h.fs, store: h.store, tree }, "1001", { name: "B110 Neu.pdf" });
      await h.pass(SECOND);
      h.store.putDocument = put;
      const now = h.clock.now();
      await recoverDownloads({ fs: h.fs, store: h.store, tree: await loadTree(h.store), now }, now);
      // Its file is found where the move put it (bug: it was to load a second time, beside itself).
      if (restored) expect((await recoverAfterRestore(h.store, h.fs, h.clock)).redownload).toBe(0);
      const next = { fs: h.fs, store: h.store, tree: await loadTree(h.store) };
      await finishMove(next);
      expect(await h.store.document("1001")).toMatchObject({
        name: "B110 Neu.pdf",
        file: "local",
        sha256: expect.any(String),
        downloadStartedAt: null,
      });
      expect(documentFiles(h.fs)).toEqual([documentPath(next.tree, "1001")]);
    });
});

it("a file on the device stays in its folder when it leaves ILIAS while a newer version of it loads", async () => {
  await reload(async (w) => {
    serve(w.h, "20", "fold", []);
    await syncNow(w);
    expect(w.row()).toMatchObject({ file: "downloading", removedAt: expect.any(Number) });
    const view = await documentsView(w.h.store);
    expect(view.folders.get("20")?.map((one) => one.id)).toEqual(["1001"]);
    // Its name stays taken: another file never lands on it.
    expect([...takenNames(await loadTree(w.h.store), "20")]).toHaveLength(1);
  });
});

it("a cut-off move brings back neither a version that was replaced since nor a row that is gone", async () => {
  await reload(async ({ h }) => {
    const row = await h.store.document("1001");
    const [from = ""] = documentFiles(h.fs);
    if (!row) throw new Error("fixture: no row");
    const settle = async (now: DocumentRow | null) => {
      if (now) await h.store.putDocument(now);
      else await h.store.deleteDocument("1001");
      await setMoving(h.store, { kind: "document", row: { ...row, name: "Alt.pdf" }, from });
      const tree = await loadTree(h.store);
      await finishMove({ fs: h.fs, store: h.store, tree });
      expect((await h.store.syncState()).moving).toBeNull();
      expect(tree.documents.get("1001") ?? null).toEqual(now);
      expect(await h.store.document("1001")).toEqual(now);
    };
    // The disk shows the move as made: nothing where the file was, a file where it should go.
    await h.fs.move(from, from.replace(/[^/]+$/, "Alt.pdf"));
    await settle({ ...row, name: "Neu.pdf", sha256: "another version" });
    await settle(null);
    await h.store.putDocument(row);
  });
});

describe("a load that ends badly after ILIAS listed a newer upload", () => {
  const TOO_LARGE = { status: 200, headers: { "content-length": "3000000000" }, body: "" };

  /** The first upload loads for 20 s; the newer one is listed meanwhile. */
  async function outdated(end: "gone" | "too-large") {
    const w = world([folder], (url) => (FILE.test(url) ? 20 * SECOND : 0));
    const { h, tap, row } = w;
    serve(h, "20", "fold", [script]);
    h.ilias.files.set("1001", V1);
    await syncNow(w);
    h.clock.advance(24 * HOUR);
    const tapped = tap();
    await h.pass(SECOND);
    await lists(update)(w);
    if (end === "gone") h.ilias.files.delete("1001");
    else h.ilias.intercept = ({ url }) => (FILE.test(url) ? TOO_LARGE : null);
    await h.pass(60 * SECOND);
    return { answer: await tapped, row: row() };
  }

  it("counts nothing against the newer one (bug: it waited hours, or for a tap)", async () => {
    const fresh = { file: "remote", failures: 0, retryAt: 0, oversize: false, downloadStartedAt: null };
    const gone = await outdated("gone");
    expect([gone.answer.kind, gone.row]).toEqual(["failed", expect.objectContaining(fresh)]);
    const large = await outdated("too-large");
    expect([large.answer, large.row]).toEqual([
      { kind: "failed", problem: "too-large" },
      expect.objectContaining(fresh),
    ]);
  });
});
