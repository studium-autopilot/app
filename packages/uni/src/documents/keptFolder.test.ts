import { describe, expect, it } from "vitest";
import { markSeen } from "./queries";
import { B110_FOLDER, createHarness, documentFiles, fakeSha, oneCourse, pdf, type Harness, type PageItem } from "./testing";

const file = (ref: string, title: string, date = "12. Okt 2026, 09:31"): PageItem => ({ ref, type: "file", title, props: ["pdf", "1.2 MB", date] });
const V1 = pdf("Titel", "Inhalt A", "Inhalt B");
const V2 = pdf("Titel", "Inhalt A", "Inhalt B geändert");
const V3 = pdf("Titel", "Inhalt A", "Inhalt B neu", "Inhalt C");
const ANNOTATED = pdf("Titel", "Inhalt A mit Notizen", "Inhalt B");
const PATH = `${B110_FOLDER}/B110 Folien.pdf`;
const NEXT = `${B110_FOLDER}/B110 Folien (neue Fassung).pdf`;
const SECOND = `${B110_FOLDER}/B110 Folien (2).pdf`;

async function downloaded(): Promise<Harness> {
  const h = createHarness();
  oneCourse(h, [file("1001", "Folien")]);
  h.ilias.files.set("1001", V1);
  await h.sync();
  await markSeen(h.store, ["1001"], h.clock);
  return h;
}

/** ILIAS lists a newer upload of the file. */
async function newVersion(h: Harness, content: string, date: string): Promise<void> {
  oneCourse(h, [file("1001", "Folien", date)]);
  h.ilias.files.set("1001", content);
  h.clock.advance(2 * 3_600_000);
  await h.sync();
}

/** The student annotated the download in another app, and the next sync put ILIAS's new version beside it. */
async function editedWithNewVersion(): Promise<Harness> {
  const h = await downloaded();
  h.fs.edit(PATH, ANNOTATED);
  await newVersion(h, V2, "13. Okt 2026, 10:00");
  expect([h.fs.files.get(PATH), h.fs.files.get(NEXT)]).toEqual([ANNOTATED, V2]);
  return h;
}

/** The app installed again, or another device on the same folder: the files stay, the database starts empty, ILIAS is as it was. */
function reinstalled(h: Harness): Harness {
  const fresh = createHarness();
  for (const path of documentFiles(h.fs)) fresh.fs.files.set(path, h.fs.files.get(path) ?? "");
  for (const [key, page] of h.ilias.pages) fresh.ilias.pages.set(key, page);
  for (const [key, body] of h.ilias.files) fresh.ilias.files.set(key, body);
  return fresh;
}

const rowOf = (h: Harness, id: string) => h.store.dump().documents.find((row) => row.id === id);

/** The paths the sync hands to the platform's step for a download, `move` from `tmp/` or `adopt`, in order. */
function platformSteps(h: Harness): string[] {
  const steps: string[] = [];
  const { move, adopt } = h.fs;
  h.fs.move = async (from, to) => {
    if (!from.startsWith("Documents/") && to.startsWith("Documents/")) steps.push(to);
    await move(from, to);
  };
  h.fs.adopt = async (path) => {
    steps.push(path);
    await adopt(path);
  };
  return steps;
}

describe("a kept folder under a fresh database (a reinstall, a new device)", () => {
  it("takes over the new version beside a file the student changed, without a second copy", async () => {
    const fresh = reinstalled(await editedWithNewVersion());
    await fresh.sync();
    expect(documentFiles(fresh.fs)).toEqual([NEXT, PATH]);
    expect([fresh.fs.files.get(PATH), fresh.fs.files.get(NEXT)]).toEqual([ANNOTATED, V2]);
    expect(rowOf(fresh, "1001")).toMatchObject({ name: "B110 Folien (neue Fassung).pdf", file: "local" });
  });

  it("leaves a file it takes over as it is, so other apps see no change", async () => {
    const plain = reinstalled(await downloaded());
    plain.fs.touch(PATH);
    const beside = reinstalled(await editedWithNewVersion());
    beside.fs.touch(NEXT);
    const before = [await plain.fs.modifiedAt(PATH), await beside.fs.modifiedAt(NEXT)];
    const steps = [platformSteps(plain), platformSteps(beside)];
    await plain.sync();
    await beside.sync();
    expect([documentFiles(plain.fs), documentFiles(beside.fs)]).toEqual([[PATH], [NEXT, PATH]]);
    expect([await plain.fs.modifiedAt(PATH), await beside.fs.modifiedAt(NEXT)]).toEqual(before);
    expect([rowOf(plain, "1001")?.fileModifiedAt, rowOf(beside, "1001")?.fileModifiedAt]).toEqual(before);
    // It still gets what a download's move gives it on the platform (the Mark-of-the-Web, the backup exclusion), once.
    expect(steps).toEqual([[PATH], [NEXT]]);
  });

  it("records the file's time after the platform's step, which may change it, so the next version replaces the file in place", async () => {
    const plain = reinstalled(await downloaded());
    const { adopt } = plain.fs;
    plain.fs.adopt = async (path) => {
      await adopt(path);
      // Windows writes the Mark-of-the-Web as a stream of the file, and that changes the file's time.
      plain.fs.touch(path);
    };
    await plain.sync();
    expect(rowOf(plain, "1001")?.fileModifiedAt).toBe(await plain.fs.modifiedAt(PATH));
    await newVersion(plain, V3, "14. Okt 2026, 10:00");
    expect(documentFiles(plain.fs)).toEqual([PATH]);
    expect(plain.fs.files.get(PATH)).toBe(V3);
  });
});

describe("every other name under a fresh database stays as it was", () => {
  it("puts a download beside a changed file as ' (2)' while no new version is there yet", async () => {
    const h = await downloaded();
    h.fs.edit(PATH, ANNOTATED);
    const fresh = reinstalled(h);
    fresh.ilias.files.set("1001", V2);
    await fresh.sync();
    expect(documentFiles(fresh.fs)).toEqual([SECOND, PATH]);
    expect([fresh.fs.files.get(PATH), fresh.fs.files.get(SECOND)]).toEqual([ANNOTATED, V2]);
  });

  it("leaves a new version with other, older bytes and puts the newer one beside it as ' (2)'", async () => {
    const fresh = reinstalled(await editedWithNewVersion());
    fresh.ilias.files.set("1001", V3);
    await fresh.sync();
    expect(documentFiles(fresh.fs)).toEqual([SECOND, NEXT, PATH]);
    expect([fresh.fs.files.get(PATH), fresh.fs.files.get(NEXT), fresh.fs.files.get(SECOND)]).toEqual([ANNOTATED, V2, V3]);
    expect(rowOf(fresh, "1001")).toMatchObject({ name: "B110 Folien (2).pdf" });
  });

  it("never takes the student's own files of those names", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien")]);
    h.ilias.files.set("1001", V1);
    h.fs.files.set(PATH, "meine Folien");
    h.fs.files.set(NEXT, "meine neue Fassung");
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([SECOND, NEXT, PATH]);
    expect([h.fs.files.get(PATH), h.fs.files.get(NEXT), h.fs.files.get(SECOND)]).toEqual(["meine Folien", "meine neue Fassung", V1]);
  });

  it("keeps the numbers of names that differ only in case", async () => {
    const h = createHarness();
    oneCourse(h, [file("1001", "Folien"), file("1002", "folien")]);
    h.ilias.files.set("1001", V1);
    h.ilias.files.set("1002", pdf("kleine Folien"));
    await h.sync();
    h.fs.edit(PATH, ANNOTATED);
    const lower = `${B110_FOLDER}/B110 folien (2).pdf`;
    expect(documentFiles(h.fs)).toEqual([PATH, lower]);
    const fresh = reinstalled(h);
    await fresh.sync();
    expect(documentFiles(fresh.fs)).toEqual([`${B110_FOLDER}/B110 Folien (3).pdf`, PATH, lower]);
    expect([fresh.fs.files.get(PATH), fresh.fs.files.get(lower)]).toEqual([ANNOTATED, pdf("kleine Folien")]);
    expect(rowOf(fresh, "1002")).toMatchObject({ name: "B110 folien (2).pdf", file: "local" });
  });

  it("never touches a changed file the student renamed; the download takes ILIAS's name", async () => {
    const h = await editedWithNewVersion();
    const renamed = `${B110_FOLDER}/Meine Folien.pdf`;
    h.fs.files.delete(PATH);
    h.fs.files.set(renamed, ANNOTATED);
    const fresh = reinstalled(h);
    await fresh.sync();
    expect(documentFiles(fresh.fs)).toEqual([NEXT, PATH, renamed]);
    expect([fresh.fs.files.get(renamed), fresh.fs.files.get(PATH)]).toEqual([ANNOTATED, V2]);
  });

  it("never takes a new version the student renamed", async () => {
    const h = await editedWithNewVersion();
    const renamed = `${B110_FOLDER}/Folien korrigiert.pdf`;
    h.fs.files.delete(NEXT);
    h.fs.files.set(renamed, V2);
    const fresh = reinstalled(h);
    await fresh.sync();
    expect(documentFiles(fresh.fs)).toEqual([SECOND, PATH, renamed]);
    expect([fresh.fs.files.get(PATH), fresh.fs.files.get(renamed)]).toEqual([ANNOTATED, V2]);
  });
});

describe("a folder another device fills too, with the earlier download known", () => {
  it("leaves a new version that device put in place first as it is, with the platform's step for a download", async () => {
    const h = await downloaded();
    // The other device's replacement: ILIAS's new bytes, a new time.
    h.fs.edit(PATH, V2);
    const before = await h.fs.modifiedAt(PATH);
    const steps = platformSteps(h);
    await newVersion(h, V2, "13. Okt 2026, 10:00");
    expect(documentFiles(h.fs)).toEqual([PATH]);
    expect(h.fs.files.get(PATH)).toBe(V2);
    expect([await h.fs.modifiedAt(PATH), rowOf(h, "1001")?.fileModifiedAt]).toEqual([before, before]);
    expect(steps).toEqual([PATH]);
    expect(rowOf(h, "1001")).toMatchObject({ name: "B110 Folien.pdf", sha256: fakeSha(V2), file: "local" });
    expect(h.store.dump().states.find((state) => state.id === "1001")?.newVersion).toMatchObject({ previousSha: fakeSha(V1) });
  });
});
