import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { COPY_IO, type CopyIo } from "./folderCopy";
import { DOCUMENTS, WRITTEN, filesIn, makePlaces, put, start as startIn, type Places } from "./home.testing";

let places: Places;
let [base, old, userData, usb, target, journal] = ["", "", "", "", "", ""];
const start = (io?: Partial<CopyIo>) => startIn(places, io);

beforeEach(() => {
  places = makePlaces();
  ({ base, old, userData, usb, target, journal } = places);
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

it("moves everything with its times, and the app's paths follow, also after a restart", async () => {
  const { home, states, files } = start();
  // Windows' times are finer than a millisecond; the app knows its files by the whole one below.
  utimesSync(join(old, "S100 Mathe/Blatt 1.pdf"), WRITTEN, WRITTEN.getTime() / 1000 + 0.0008);
  chmodSync(join(old, "Eigene Notizen.docx"), 0o444);

  expect(await home.moveInto(usb)).toBe("picked");

  expect(filesIn(target)).toEqual(DOCUMENTS);
  expect(existsSync(old)).toBe(false);
  expect(Math.floor(statSync(join(target, "S100 Mathe/Blatt 1.pdf")).mtimeMs)).toBe(WRITTEN.getTime());
  expect(statSync(join(target, "Eigene Notizen.docx")).mode & 0o200).toBe(0);
  expect(states.map((state) => [state.status, state.folder])).toEqual([
    ["moving", old],
    ["moving", target],
    ["ready", target],
  ]);
  expect(await files.size("Documents/S100 Mathe/Blatt 1.pdf")).toBe(5);
  expect(start().home.state()).toEqual({ folder: target, chosen: true, picks: 1, status: "ready" });
  // And back: into the folder itself when it is the picked one.
  expect(await home.moveInto(join(base, "Documents"))).toBe("picked");
  expect(filesIn(old)).toEqual(DOCUMENTS);
  expect(home.state()).toMatchObject({ folder: old, chosen: false });
});

it("loses nothing wherever a move is cut off, and goes on at the next start", async () => {
  for (let cut = 0; cut < Object.keys(DOCUMENTS).length; cut++) {
    let copies = 0;
    // As a power cut in the middle of a copy: half a file, and the run never comes back to tidy up.
    const dying = start({
      copyFile: async (from, to) => {
        if (copies++ < cut) return COPY_IO.copyFile(from, to);
        writeFileSync(to, "ha");
        await new Promise<never>(() => undefined);
      },
    });
    void dying.home.moveInto(usb);
    await expect.poll(() => copies).toBe(cut + 1);
    expect(filesIn(dying.home.folder())).toEqual(DOCUMENTS);
    expect(JSON.parse(readFileSync(journal, "utf8"))).toMatchObject({ folder: null, move: { from: old, to: target } });

    const next = start();
    await next.home.resume();
    expect(filesIn(target)).toEqual(DOCUMENTS);
    expect(next.home.folder()).toBe(target);
    expect(existsSync(old)).toBe(false);

    rmSync(usb, { recursive: true });
    mkdirSync(usb);
    rmSync(journal);
    put(old, DOCUMENTS);
  }
});

it("deletes an old file only once its bytes are in the new folder", async () => {
  // Cut off after the new folder took over: one file is deleted already, one was edited since and one came.
  put(target, DOCUMENTS);
  rmSync(join(old, "S100 Mathe"), { recursive: true });
  put(old, { "Eigene Notizen.docx": "mine, edited", "Neu.txt": "new" });
  writeFileSync(journal, JSON.stringify({ folder: target, picks: 1, move: { from: old, to: target } }));
  const { home } = start();

  await home.resume();

  expect(filesIn(target)).toEqual({ ...DOCUMENTS, "Eigene Notizen (2).docx": "mine, edited", "Neu.txt": "new" });
  expect(existsSync(old)).toBe(false);
});

it("replaces nothing in a folder that has files, and merges the same ones", async () => {
  const lower = join(usb, "studium autopilot");
  put(lower, { "Eigene Notizen.docx": "someone else's", "S100 Mathe/Blatt 1.pdf": "sheet" });
  const { home } = start();

  expect(await home.moveInto(lower)).toBe("picked");

  expect(filesIn(lower)).toEqual({
    ...DOCUMENTS,
    "Eigene Notizen.docx": "someone else's",
    "Eigene Notizen (2).docx": "mine",
  });
});

it("leaves everything as it was when the new place has no room, a copy fails or differs", async () => {
  put(join(usb, "Studium Autopilot"), { "theirs.txt": "stays" });
  let copies = 0;
  const problems: [Partial<CopyIo>, string][] = [
    [{ freeBytes: async () => 10 }, "full"],
    [{ copyFile: async () => Promise.reject(Object.assign(new Error("full"), { code: "ENOSPC" })) }, "full"],
    [
      {
        copyFile: async (from, to) =>
          copies++ < 2 ? COPY_IO.copyFile(from, to) : Promise.reject(Object.assign(new Error("gone"), { code: "EIO" })),
      },
      "failed",
    ],
    [{ copyFile: async (_from, to) => writeFileSync(to, "wrong") }, "failed"],
  ];
  for (const [io, answer] of problems) {
    const { home } = start(io);
    expect(await home.moveInto(usb)).toBe(answer);
    expect(home.state()).toMatchObject({ folder: old, chosen: false, status: "ready" });
    expect(filesIn(old)).toEqual(DOCUMENTS);
    expect(filesIn(usb)).toEqual({ "Studium Autopilot/theirs.txt": "stays" });
  }
});

it("refuses the folder in itself and the app's own, and follows no link out of it", async () => {
  const outside = join(base, "outside");
  put(outside, { "private.txt": "x" });
  symlinkSync(outside, join(old, "link"), "junction");
  const { home } = start();

  expect(await home.moveInto(join(old, "S100 Mathe"))).toBe("refused");
  expect(await home.moveInto(userData)).toBe("refused");
  expect(await home.moveInto(dirname(old))).toBe("same");
  expect(filesIn(old)).toMatchObject(DOCUMENTS);

  expect(await home.moveInto(usb)).toBe("picked");
  expect(filesIn(join(usb, "Studium Autopilot"))).toEqual(DOCUMENTS);
  expect(readdirSync(old)).toEqual(["link"]);
  expect(filesIn(outside)).toEqual({ "private.txt": "x" });
});

it("says a folder that is gone, never makes it again empty, and takes it back when the drive returns", async () => {
  await start().home.moveInto(usb);
  rmSync(usb, { recursive: true });
  const { home, files } = start();

  expect(home.state().status).toBe("lost");
  await home.resume();
  await expect(files.exists("Documents/S100 Mathe/Blatt 1.pdf")).rejects.toThrow();
  await expect(files.mkdir("Documents/S100 Mathe")).rejects.toThrow();
  expect(existsSync(usb)).toBe(false);

  put(target, DOCUMENTS);
  expect(home.state().status).toBe("ready");
  rmSync(usb, { recursive: true });
  const other = join(base, "other");
  mkdirSync(other);
  expect(await home.moveInto(other)).toBe("picked");
  expect(home.state()).toMatchObject({ folder: join(other, basename(old)), picks: 2, status: "ready" });
});

it("takes the old folder when the new drive goes before the old files are deleted", async () => {
  writeFileSync(journal, JSON.stringify({ folder: target, picks: 1, move: { from: old, to: target } }));
  const { home } = start();
  expect(home.state().status).toBe("lost");
  await home.resume();
  expect(filesIn(old)).toEqual(DOCUMENTS);

  const other = join(base, "other");
  mkdirSync(other);
  expect(await home.moveInto(other)).toBe("picked");
  expect(filesIn(join(other, "Studium Autopilot"))).toEqual(DOCUMENTS);
});

it("holds a change back until the move is over, and lets reading go on", async () => {
  let go = (): void => undefined;
  const allowed = new Promise<void>((resolve) => (go = resolve));
  const { home, files } = start({ copyFile: async (from, to) => (await allowed, COPY_IO.copyFile(from, to)) });
  await files.writeBytes("tmp/a.part", new Uint8Array([97]));
  const moving = home.moveInto(usb);
  await expect.poll(() => home.state().status).toBe("moving");

  const placed = files.move("tmp/a.part", "Documents/S100 Mathe/Blatt 2.pdf");
  await files.writeBytes("tmp/b.part", new Uint8Array([98]));
  await files.remove("tmp/b.part");
  expect(await files.size("Documents/S100 Mathe/Blatt 1.pdf")).toBe(5);
  go();

  expect(await moving).toBe("picked");
  await placed;
  expect(filesIn(join(usb, "Studium Autopilot"))).toEqual({ ...DOCUMENTS, "S100 Mathe/Blatt 2.pdf": "a" });
  expect(existsSync(old)).toBe(false);
});
