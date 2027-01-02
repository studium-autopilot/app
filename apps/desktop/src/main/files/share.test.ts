import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { shareDocuments } from "./share";

let base: string;
const uriOf = (...path: string[]) => pathToFileURL(join(base, ...path)).href;

beforeEach(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "sa-share-")));
  mkdirSync(join(base, "documents"));
  for (const name of ["Folien 1.pdf", "Folien 2.pdf"]) writeFileSync(join(base, "documents", name), "x");
  writeFileSync(join(base, "outside.txt"), "x");
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

const chosen = () => ["Folien 1.pdf", "Folien 2.pdf", "gelöscht.pdf"].map((name) => uriOf("documents", name));

it("puts every chosen file that is there in one share window", async () => {
  const show = vi.fn(async () => "");
  const shell = { showItemInFolder: vi.fn() };
  const folders = [join(base, "documents")];
  expect(await shareDocuments(folders, { show, shell }, chosen())).toBe(2);
  expect(await shareDocuments(folders, { show, shell }, chosen().slice(1, 2))).toBe(1);
  expect(await shareDocuments(folders, { show, shell }, chosen().slice(2))).toBe(0);
  const files = ["Folien 1.pdf", "Folien 2.pdf"].map((name) => join(base, "documents", name));
  expect(show.mock.calls).toEqual([[{ title: "2 Dateien", files }], [{ title: "Folien 2.pdf", files: [files[1]] }]]);
  expect(shell.showItemInFolder).not.toHaveBeenCalled();
});

it("shows them in Explorer where Windows has no share window", async () => {
  const shown: string[] = [];
  const shell = { showItemInFolder: (path: string) => void shown.push(basename(path)) };
  const folders = [join(base, "documents")];
  expect(await shareDocuments(folders, { show: null, shell }, chosen())).toBe(2);
  const show = () => Promise.reject(new Error("helper failed"));
  expect(await shareDocuments(folders, { show, shell }, chosen())).toBe(2);
  expect(shown).toEqual(["Folien 1.pdf", "Folien 1.pdf"]);
});

it("hands out nothing from outside the student's folder", async () => {
  const show = vi.fn(async () => "");
  const sharing = shareDocuments([join(base, "documents")], { show, shell: { showItemInFolder: vi.fn() } }, [
    ...chosen(),
    uriOf("outside.txt"),
  ]);
  await expect(sharing).rejects.toThrow("path refused");
  expect(show).not.toHaveBeenCalled();
});
