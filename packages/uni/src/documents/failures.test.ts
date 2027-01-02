import { describe, expect, it } from "vitest";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import { UniError } from "../errors";
import { html } from "../http/fakeTransport";
import { tempPathOf } from "./fileSystem";
import { recoverAfterRestore, removeDownloads } from "./localFiles";
import { markSeen } from "./queries";
import { downloadDocument } from "./tap";
import {
  B110_FOLDER,
  createHarness,
  documentFiles,
  oneCourse,
  pdf,
  serve,
  type Harness,
  type PageItem,
} from "./testing";

const HOUR = 3_600_000;
const file = (ref: string, title: string, props = ["pdf", "1.2 MB", "12. Okt 2026, 09:31"]): PageItem => ({
  ref,
  type: "file",
  title,
  props,
});
const rowOf = (h: Harness, id: string) => h.store.dump().documents.find((row) => row.id === id);

async function twoFolders(options: Parameters<typeof createHarness>[0] = {}): Promise<Harness> {
  const h = createHarness(options);
  oneCourse(h, [
    { ref: "1100", type: "fold", title: "Folien" },
    { ref: "1200", type: "fold", title: "Übungen" },
  ]);
  serve(h, "1100", "fold", [file("1101", "Kapitel 1")]);
  serve(h, "1200", "fold", [file("1201", "Blatt 1")]);
  h.ilias.files.set("1101", pdf("eins"));
  h.ilias.files.set("1201", pdf("blatt"));
  return h;
}

const noneRemoved = (h: Harness) =>
  h.store.dump().documents.every((row) => row.removedAt === null) &&
  h.store.dump().containers.every((row) => row.removedAt === null);

describe("errors mid-run and stops", () => {
  it("stores 429 backoff without marking anything gone, and stops on mid-run login failure or vpn-required", async () => {
    const h = await twoFolders();
    await h.sync();
    serve(h, "1100", "fold", []);
    h.ilias.intercept = (r) =>
      /ref_id=1100\b/.test(r.url) ? { status: 429, headers: { "retry-after": "120" }, body: "" } : null;
    h.clock.advance(2 * HOUR);
    const limited = await h.sync();
    expect(limited.stop).toEqual({ reason: "unavailable", status: 429, until: h.clock.now() + 120_000 });
    expect(noneRemoved(h)).toBe(true);
    h.clock.advance(60_000);
    expect((await h.sync()).stop?.reason).toBe("backoff");

    const authFail = await twoFolders({ loginResult: { kind: "done", outcome: { kind: "rejected" } } });
    await authFail.sync();
    authFail.ilias.intercept = (r) => (/ref_id=1100\b/.test(r.url) ? html(iliasLogin) : null);
    authFail.clock.advance(2 * HOUR);
    expect((await authFail.sync()).stop?.reason).toBe("login");
    expect(noneRemoved(authFail)).toBe(true);

    const vpn = await twoFolders();
    await vpn.sync();
    vpn.clock.advance(2 * HOUR);
    vpn.ilias.intercept = () => {
      throw new UniError("vpn-required", { host: "ovidius.uni-tuebingen.de" });
    };
    expect((await vpn.sync()).stop).toEqual({ reason: "vpn-required" });
    // A current file that is on the device needs no server; one that has to be loaded says why it can't be.
    expect((await downloadDocument("1201", vpn)).kind).toBe("ok");
    await removeDownloads(vpn.store, vpn.fs);
    expect(await downloadDocument("1201", vpn)).toEqual({ kind: "stopped", stop: { reason: "vpn-required" } });
  });

  it("keeps files over the 50 MB limit remote for tap-to-download", async () => {
    const h = createHarness();
    oneCourse(h, [
      file("1001", "Vorlesung 1", ["mp4", "60 MB", "12. Okt 2026, 09:31"]),
      file("1002", "Aufzeichnung", ["mp4", "12. Okt 2026, 09:31"]),
    ]);
    h.ilias.files.set("1001", "sixty megabytes");
    h.ilias.files.set("1002", "x".repeat(50_000_001));
    await h.sync();
    expect([rowOf(h, "1001")?.file, rowOf(h, "1002")?.oversize, documentFiles(h.fs)]).toEqual(["remote", true, []]);
    const tapped = await downloadDocument("1001", {
      client: h.client,
      store: h.store,
      fs: h.fs,
      pageTexts: h.pageTexts,
      clock: h.clock,
      catalog: h.catalog,
    });
    expect(tapped).toEqual({ kind: "ok", path: `${B110_FOLDER}/B110 Vorlesung 1.mp4`, newVersion: null });
  });
});

describe("crashes, restore and sign-out safety", () => {
  it("recovers a crashed download and cleans temp files", async () => {
    const h = await twoFolders();
    await h.sync();
    const local = rowOf(h, "1101")!;
    await h.store.putDocument({ ...local, file: "downloading", downloadStartedAt: h.clock.now() });
    h.fs.files.set(tempPathOf("1101"), "half");
    h.clock.advance(10 * 60_000);
    await h.sync();
    expect(h.fs.files.has(tempPathOf("1101"))).toBe(false);
    expect(rowOf(h, "1101")).toMatchObject({ file: "local", sha256: local.sha256 });
  });

  it("respects student-deleted files while re-downloading after a device restore", async () => {
    const h = createHarness();
    const items = [file("1001", "Folie 1"), file("1002", "Folie 2")];
    oneCourse(h, items);
    for (const item of items) h.ilias.files.set(item.ref, pdf(item.title));
    await h.sync();
    await markSeen(h.store, ["1001"], h.clock);
    h.fs.files.delete(`${B110_FOLDER}/B110 Folie 1.pdf`);
    h.clock.advance(60_000);
    expect((await h.sync()).deletedByStudent).toBe(1);
    expect(rowOf(h, "1001")).toMatchObject({ file: "remote", deletedAt: h.clock.now() });

    h.fs.files.delete(`${B110_FOLDER}/B110 Folie 2.pdf`);
    expect(await recoverAfterRestore(h.store, h.fs, h.clock)).toEqual({ redownload: 1, onDisk: [] });
    h.clock.advance(60_000);
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/B110 Folie 2.pdf`]);
  });

  it("on sign-out deletes only unmodified sync downloads and leaves own and annotated files intact", async () => {
    const h = await twoFolders();
    await h.sync();
    h.fs.files.set("Documents/Lebenslauf.pdf", "own");
    h.fs.files.set(`${B110_FOLDER}/Folien/Mitschrift.pdf`, "notes");
    h.fs.files.set(`${B110_FOLDER}/Übungen/B110 Blatt 1.pdf`, `${pdf("blatt")}|annotations`);
    await removeDownloads(h.store, h.fs);
    expect(documentFiles(h.fs)).toEqual([
      `${B110_FOLDER}/Folien/Mitschrift.pdf`,
      `${B110_FOLDER}/Übungen/B110 Blatt 1.pdf`,
      "Documents/Lebenslauf.pdf",
    ]);
  });
});
