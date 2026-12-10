import { describe, expect, it } from "vitest";
import { removeDownloads } from "./localFiles";
import { markSeen } from "./queries";
import { B110_FOLDER, createHarness, documentFiles, oneCourse, pdf, serve, type Harness, type PageItem } from "./testing";

const file = (ref: string, title: string, date = "12. Okt 2026, 09:31"): PageItem => ({ ref, type: "file", title, props: ["pdf", "1.2 MB", date] });
const V1 = pdf("Titel", "Inhalt A", "Inhalt B");
const V2 = pdf("Titel", "Inhalt A", "Inhalt B geändert");
const PATH = `${B110_FOLDER}/B110 Folien.pdf`;
const NEXT = `${B110_FOLDER}/B110 Folien (neue Fassung).pdf`;

async function downloaded(): Promise<Harness> {
  const h = createHarness();
  oneCourse(h, [file("1001", "Folien")]);
  h.ilias.files.set("1001", V1);
  await h.sync();
  await markSeen(h.store, ["1001"], h.clock);
  return h;
}

/** ILIAS lists a newer upload of the file. */
async function newVersion(h: Harness): Promise<void> {
  oneCourse(h, [file("1001", "Folien", "13. Okt 2026, 10:00")]);
  h.ilias.files.set("1001", V2);
  h.clock.advance(2 * 3_600_000);
  await h.sync();
}

describe("files other apps changed belong to the student", () => {
  it("keeps an edit that kept the size, and puts the new version next to it", async () => {
    const h = await downloaded();
    const annotated = [...V1].reverse().join("");
    h.fs.edit(PATH, annotated);
    await newVersion(h);
    expect(h.fs.files.get(PATH)).toBe(annotated);
    expect(h.fs.files.get(NEXT)).toBe(V2);
  });

  it("replaces a file another app only touched, in place", async () => {
    const h = await downloaded();
    h.fs.touch(PATH);
    await newVersion(h);
    expect(documentFiles(h.fs)).toEqual([PATH]);
    expect(h.fs.files.get(PATH)).toBe(V2);
  });

  it("takes over a file that already is the new version, as another device sharing iCloud Drive leaves it", async () => {
    const h = await downloaded();
    h.fs.edit(PATH, V2);
    await newVersion(h);
    expect(documentFiles(h.fs)).toEqual([PATH]);
    expect(h.fs.files.get(PATH)).toBe(V2);
  });

  it("never deletes an edited file on sign-out, also one edited at the same size", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien"), file("1002", "Blatt"), file("1003", "Skript")]);
    for (const id of ["1001", "1002", "1003"]) h.ilias.files.set(id, pdf(`Datei ${id}`));
    await h.sync();
    h.fs.edit(`${B110_FOLDER}/B110 Blatt.pdf`, pdf("Datei 1002 mit Notizen"));
    h.fs.edit(`${B110_FOLDER}/B110 Skript.pdf`, pdf("Datei 3001"));
    await removeDownloads(h.store, h.fs);
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/B110 Blatt.pdf`, `${B110_FOLDER}/B110 Skript.pdf`]);
  });
});

describe("a folder another device shares through iCloud Drive", () => {
  it("keeps one copy when a file ILIAS renamed is at its new name already", async () => {
    const h = await downloaded();
    const renamed = `${B110_FOLDER}/B110 Folien neu.pdf`;
    h.fs.files.set(renamed, V1);
    oneCourse(h, [file("1001", "Folien neu")]);
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([renamed]);
    expect(h.store.dump().documents.find((row) => row.id === "1001")).toMatchObject({ name: "B110 Folien neu.pdf", file: "local" });
  });

  it("keeps one copy when a folder ILIAS renamed is at its new name already", async () => {
    const h = createHarness();
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Übungen" }]);
    serve(h, "1100", "fold", [file("1101", "Blatt 1")]);
    h.ilias.files.set("1101", pdf("Blatt 1"));
    await h.sync();
    h.fs.files.set(`${B110_FOLDER}/Übungsblätter/B110 Blatt 1.pdf`, pdf("Blatt 1"));
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Übungsblätter" }]);
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Übungsblätter/B110 Blatt 1.pdf`]);
  });

  it("gives the copy it keeps the platform's step for a download, before it reads that file's time", async () => {
    const h = await downloaded();
    const renamed = `${B110_FOLDER}/B110 Folien neu.pdf`;
    h.fs.files.set(renamed, V1);
    const log: string[] = [];
    const { adopt, modifiedAt, remove } = h.fs;
    h.fs.adopt = async (path) => {
      log.push(`adopt ${path}`);
      await adopt(path);
      // Windows writes the Mark-of-the-Web as a stream of the file, and that changes the file's time.
      h.fs.touch(path);
    };
    h.fs.remove = async (path) => {
      log.push(`remove ${path}`);
      await remove(path);
    };
    h.fs.modifiedAt = async (path) => {
      if (path === renamed) log.push(`time ${path}`);
      return modifiedAt(path);
    };
    oneCourse(h, [file("1001", "Folien neu")]);
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    // Its own copy goes only once the kept file has its step: a failed step leaves the merge for the next run.
    expect(log.filter((entry) => !entry.startsWith("time"))).toEqual([`adopt ${renamed}`, `remove ${PATH}`]);
    oneCourse(h, [file("1001", "Folien neu", "13. Okt 2026, 10:00")]);
    h.ilias.files.set("1001", V2);
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    expect(log[0]).toBe(`adopt ${renamed}`);
    expect(log).toContain(`time ${renamed}`);
    expect(documentFiles(h.fs)).toEqual([renamed]);
    expect(h.fs.files.get(renamed)).toBe(V2);
  });

  it("gives a file it keeps in a folder ILIAS renamed the platform's step for a download", async () => {
    const h = createHarness();
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Übungen" }]);
    serve(h, "1100", "fold", [file("1101", "Blatt 1"), file("1102", "Blatt 2")]);
    h.ilias.files.set("1101", pdf("Blatt 1"));
    h.ilias.files.set("1102", pdf("Blatt 2"));
    await h.sync();
    const kept = `${B110_FOLDER}/Übungsblätter/B110 Blatt 1.pdf`;
    h.fs.files.set(kept, pdf("Blatt 1"));
    // The student's own file of that name, with other bytes: never the sync's to mark.
    h.fs.files.set(`${B110_FOLDER}/Übungsblätter/B110 Blatt 2.pdf`, pdf("Meine Lösung"));
    const log: string[] = [];
    const { adopt, remove } = h.fs;
    h.fs.adopt = async (path) => {
      log.push(`adopt ${path}`);
      await adopt(path);
    };
    h.fs.remove = async (path) => {
      log.push(`remove ${path}`);
      await remove(path);
    };
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Übungsblätter" }]);
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    expect(log).toEqual([`adopt ${kept}`, `remove ${B110_FOLDER}/Übungen/B110 Blatt 1.pdf`]);
  });

  it("never gives the student's file at a renamed file's new name the platform's step; the file takes a free name", async () => {
    const h = await downloaded();
    const own = `${B110_FOLDER}/B110 Folien neu.pdf`;
    h.fs.files.set(own, pdf("Meine Notizen"));
    const adopted: string[] = [];
    const { adopt } = h.fs;
    h.fs.adopt = async (path) => {
      adopted.push(path);
      await adopt(path);
    };
    oneCourse(h, [file("1001", "Folien neu")]);
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    expect(adopted).toEqual([]);
    expect(h.fs.files.get(own)).toBe(pdf("Meine Notizen"));
    expect(documentFiles(h.fs)).toHaveLength(2);
  });
});

describe("renames and moves in the Files app", () => {
  it("make the sync neither download again nor delete anything, also not for a new version", async () => {
    const h = await downloaded();
    const renamed = `${B110_FOLDER}/Meine Folien.pdf`;
    h.fs.files.delete(PATH);
    h.fs.files.set(renamed, V1);
    await newVersion(h);
    expect(documentFiles(h.fs)).toEqual([renamed]);
    expect(h.requests.filter((request) => /sendfile/.test(request.url))).toHaveLength(1);
    await removeDownloads(h.store, h.fs);
    expect(documentFiles(h.fs)).toEqual([renamed]);
  });

  it("keep a renamed folder and its files; new files go to the folder the sync knows", async () => {
    const h = createHarness();
    oneCourse(h, [{ ref: "1100", type: "fold", title: "Übungen" }]);
    serve(h, "1100", "fold", [file("1101", "Blatt 1")]);
    h.ilias.files.set("1101", pdf("Blatt 1"));
    await h.sync();
    const moved = `${B110_FOLDER}/Meine Übungen/B110 Blatt 1.pdf`;
    h.fs.files.delete(`${B110_FOLDER}/Übungen/B110 Blatt 1.pdf`);
    h.fs.files.set(moved, pdf("Blatt 1"));
    serve(h, "1100", "fold", [file("1101", "Blatt 1"), file("1102", "Blatt 2")]);
    h.ilias.files.set("1102", pdf("Blatt 2"));
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([moved, `${B110_FOLDER}/Übungen/B110 Blatt 2.pdf`]);
    expect(h.requests.filter((request) => /ref_id=1101\b/.test(request.url) && /sendfile/.test(request.url))).toHaveLength(1);
  });
});
