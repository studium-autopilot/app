/** A move that didn't finish, picked again, and files the student saves while one runs: nothing is deleted that isn't somewhere else. */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { COPY_IO, type CopyIo } from "./folderCopy";
import { DOCUMENTS, filesIn, makePlaces, put, start as startIn, type Places } from "./home.testing";

let places: Places;
const start = (io?: Partial<CopyIo>) => startIn(places, io);
const journalSays = (saved: object) => writeFileSync(places.journal, JSON.stringify({ picks: 1, ...saved }));

beforeEach(() => void (places = makePlaces()));
afterEach(() => rmSync(places.base, { recursive: true, force: true }));

it("keeps the old files when the stick went before they were deleted and their folder is picked again", async () => {
  const { old, usb, target } = places;
  put(target, DOCUMENTS);
  journalSays({ folder: target, move: { from: old, to: target } });
  renameSync(usb, `${usb} out`);
  const { home } = start();
  await home.resume();
  expect(home.state().status).toBe("lost");

  expect(await home.moveInto(dirname(old))).toBe("picked");

  expect(filesIn(old)).toEqual(DOCUMENTS);
  expect(home.state()).toMatchObject({ folder: old, chosen: false, picks: 2, status: "ready" });
  expect(JSON.parse(readFileSync(places.journal, "utf8"))).toMatchObject({ move: null });
});

it("moves once when the same folder is picked after a switch that couldn't be written", async () => {
  const { old, usb, target, journal } = places;
  const { home } = start({
    copyFile: async (from, to) => {
      await COPY_IO.copyFile(from, to);
      mkdirSync(`${journal}.new`, { recursive: true });
    },
  });
  expect(await home.moveInto(usb)).toBe("failed");
  expect(filesIn(old)).toEqual(DOCUMENTS);
  rmSync(`${journal}.new`, { recursive: true });

  expect(await home.moveInto(usb)).toBe("picked");

  expect(filesIn(target)).toEqual(DOCUMENTS);
  expect(existsSync(old)).toBe(false);
});

it("lets a pick wait for the move the start goes on with", async () => {
  const { old, usb, target } = places;
  put(target, { "S100 Mathe/Blatt 1.pdf": "sheet" });
  journalSays({ folder: null, move: { from: old, to: target } });
  const { home } = start();

  const [, answer] = await Promise.all([home.resume(), home.moveInto(usb)]);

  expect(answer).toBe("same");
  expect(filesIn(target)).toEqual(DOCUMENTS);
  expect(home.state().folder).toBe(target);
});

it("goes back to the old folder although a file was left in it", async () => {
  const { old, target } = places;
  put(target, DOCUMENTS);
  rmSync(join(old, "B110 Marketing"), { recursive: true });
  journalSays({ folder: target, move: { from: old, to: target } });
  const { home } = start();

  expect(await home.moveInto(dirname(old))).toBe("picked");

  expect(filesIn(old)).toEqual(DOCUMENTS);
  expect(existsSync(target)).toBe(false);
});

it("keeps an edit saved to the old file while it is compared for the last time", async () => {
  const { old, usb, target } = places;
  const file = join(old, "Eigene Notizen.docx");
  const { home } = start({
    sameBytes: async (a, b) => {
      const same = await COPY_IO.sameBytes(a, b);
      if (a === file && b === join(target, "Eigene Notizen.docx")) appendFileSync(file, ", edited");
      return same;
    },
  });

  expect(await home.moveInto(usb)).toBe("picked");
  expect(filesIn(old)).toEqual({ "Eigene Notizen.docx": "mine, edited" });

  await start().home.resume();
  expect(filesIn(target)).toEqual({ ...DOCUMENTS, "Eigene Notizen (2).docx": "mine, edited" });
  expect(existsSync(old)).toBe(false);
});

it("keeps a new file the student edited when the rest of the copy fails", async () => {
  const { old, usb, target } = places;
  let first = "";
  const { home } = start({
    copyFile: async (from, to) => {
      if (first) {
        appendFileSync(join(target, first), ", edited");
        throw Object.assign(new Error("gone"), { code: "EIO" });
      }
      first = from.slice(old.length + 1);
      await COPY_IO.copyFile(from, to);
    },
  });

  expect(await home.moveInto(usb)).toBe("failed");

  expect(filesIn(old)).toEqual(DOCUMENTS);
  expect(Object.values(filesIn(target))).toEqual([expect.stringMatching(/, edited$/)]);
});

it("needs room only for what isn't copied yet, and leaves no empty folder when there is none", async () => {
  const { old, usb, target } = places;
  expect(await start({ freeBytes: async () => 10 }).home.moveInto(usb)).toBe("full");
  expect(existsSync(target)).toBe(false);

  put(target, DOCUMENTS);
  rmSync(join(target, "Eigene Notizen.docx"));
  journalSays({ folder: null, move: { from: old, to: target } });
  const { home } = start({ freeBytes: async () => 4 });
  await home.resume();
  expect(home.folder()).toBe(target);
});

it("says that a file is only in the cloud when Windows can't fetch it, and moves once it can", async () => {
  const { old, usb, target } = places;
  // As a file OneDrive freed: it has a size, and no room on the disk is taken.
  const freed = join(old, "B110 Marketing/Folien/02 Preise.pdf");
  writeFileSync(freed, "");
  truncateSync(freed, 6);
  // Long enough that it takes room on the disk: NTFS keeps a tiny file without any.
  writeFileSync(join(old, "Eigene Notizen.docx"), "mine ".repeat(2000));
  const before = filesIn(old);
  let offline = true;
  const unread =
    (name: string): CopyIo["copyFile"] =>
    async (from, to) =>
      offline && from.endsWith(name)
        ? Promise.reject(Object.assign(new Error("unknown error"), { code: "UNKNOWN" }))
        : COPY_IO.copyFile(from, to);

  expect(await start({ copyFile: unread("Notizen.docx") }).home.moveInto(usb)).toBe("failed");
  const { home } = start({ copyFile: unread("Preise.pdf") });
  expect(await home.moveInto(usb)).toBe("cloud");
  expect(filesIn(old)).toEqual(before);
  expect(existsSync(target)).toBe(false);

  offline = false;
  expect(await home.moveInto(usb)).toBe("picked");
  expect(filesIn(target)).toEqual(before);
});

it("counts the folder as gone, and never as not picked, while folder.json can't be read", async () => {
  const { old, usb, target, journal } = places;
  await start().home.moveInto(usb);
  const saved = readFileSync(journal, "utf8");
  writeFileSync(journal, saved.slice(0, 10));

  const { home } = start();
  expect(home.state().status).toBe("lost");
  expect(home.state().picks).toBeGreaterThan(1);
  expect(existsSync(old)).toBe(false);

  // Only held by another program for a moment.
  writeFileSync(journal, saved);
  expect(home.state()).toEqual({ folder: target, chosen: true, picks: 1, status: "ready" });

  // Broken for good: a pick helps.
  writeFileSync(journal, "");
  const next = start().home;
  expect(await next.moveInto(usb)).toBe("picked");
  expect(next.state()).toMatchObject({ folder: target, status: "ready" });
  expect(filesIn(target)).toEqual(DOCUMENTS);
});
