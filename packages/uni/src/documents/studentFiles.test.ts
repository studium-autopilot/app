import { describe, expect, it } from "vitest";
import { removeDownloads } from "./localFiles";
import { markSeen } from "./queries";
import { B110_FOLDER, createHarness, documentFiles, oneCourse, pdf, type Harness, type PageItem } from "./testing";

const file = (ref: string, title: string, date = "12. Okt 2026, 09:31"): PageItem => ({
  ref,
  type: "file",
  title,
  props: ["pdf", "1.2 MB", date],
});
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

async function newVersion(h: Harness): Promise<void> {
  oneCourse(h, [file("1001", "Folien", "13. Okt 2026, 10:00")]);
  h.ilias.files.set("1001", V2);
  h.clock.advance(2 * 3_600_000);
  await h.sync();
}

describe("student-modified files are never overwritten or deleted", () => {
  it("keeps a same-size edit beside the new version, replaces a mere touch in place, and preserves edited files on sign-out", async () => {
    const edited = await downloaded();
    const annotated = [...V1].reverse().join("");
    edited.fs.edit(PATH, annotated);
    await newVersion(edited);
    expect([edited.fs.files.get(PATH), edited.fs.files.get(NEXT)]).toEqual([annotated, V2]);
    await removeDownloads(edited.store, edited.fs);
    expect(documentFiles(edited.fs)).toEqual([PATH]);

    const touched = await downloaded();
    touched.fs.touch(PATH);
    await newVersion(touched);
    expect([documentFiles(touched.fs), touched.fs.files.get(PATH)]).toEqual([[PATH], V2]);
  });

  it("adopts an already-synced copy on reinstall or shared folder without overwriting student files", async () => {
    const h = await downloaded();
    h.fs.edit(PATH, pdf("Titel", "Inhalt A mit Notizen", "Inhalt B"));
    await newVersion(h);
    const fresh = createHarness();
    for (const p of documentFiles(h.fs)) fresh.fs.files.set(p, h.fs.files.get(p) ?? "");
    for (const [k, page] of h.ilias.pages) fresh.ilias.pages.set(k, page);
    for (const [k, body] of h.ilias.files) fresh.ilias.files.set(k, body);
    await fresh.sync();
    expect(documentFiles(fresh.fs)).toEqual([NEXT, PATH]);
    expect(fresh.store.dump().documents.find((r) => r.id === "1001")).toMatchObject({
      name: "B110 Folien (neue Fassung).pdf",
      file: "local",
    });
  });

  it("never overwrites a student's file at a renamed target and ignores files renamed in the Files app", async () => {
    const h = await downloaded();
    const own = `${B110_FOLDER}/B110 Folien neu.pdf`;
    h.fs.files.set(own, pdf("Meine Notizen"));
    oneCourse(h, [file("1001", "Folien neu")]);
    h.clock.advance(2 * 3_600_000);
    await h.sync();
    expect(h.fs.files.get(own)).toBe(pdf("Meine Notizen"));
    expect(documentFiles(h.fs)).toHaveLength(2);

    const moved = await downloaded();
    const renamed = `${B110_FOLDER}/Meine Folien.pdf`;
    moved.fs.files.delete(PATH);
    moved.fs.files.set(renamed, V1);
    await newVersion(moved);
    expect(documentFiles(moved.fs)).toEqual([renamed]);
  });
});
