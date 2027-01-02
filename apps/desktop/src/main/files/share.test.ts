import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { PassThrough } from "node:stream";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { shareDocuments, shareWindow } from "./share";

vi.mock("node:child_process", () => ({ spawn: vi.fn() }));
vi.mock("../helper", () => ({ WINDOWS_HELPER: "reminders.exe" }));

let base: string;
let copies: string;
const uriOf = (...path: string[]) => pathToFileURL(join(base, ...path)).href;

beforeEach(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "sa-share-")));
  copies = join(base, "copies");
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
  expect(await shareDocuments(folders, { show, copies, shell }, chosen())).toBe(2);
  expect(await shareDocuments(folders, { show, copies, shell }, chosen().slice(1, 2))).toBe(1);
  expect(await shareDocuments(folders, { show, copies, shell }, chosen().slice(2))).toBe(0);
  const files = ["Folien 1.pdf", "Folien 2.pdf"].map((name) => join(base, "documents", name));
  expect(show.mock.calls).toEqual([[{ title: "2 Dateien", files }], [{ title: "Folien 2.pdf", files: [files[1]] }]]);
  expect(shell.showItemInFolder).not.toHaveBeenCalled();
});

it("shares a copy of a file whose path is too long for Windows, and the others as they are", async () => {
  const deep = ["documents", "Kurs ".repeat(20).trim(), "Ordner ".repeat(16).trim(), "Woche 1"];
  mkdirSync(join(base, ...deep), { recursive: true });
  writeFileSync(join(base, ...deep, "Skript.pdf"), "deep");
  const show = vi.fn(async (_what: { title: string; files: string[] }) => "");
  const sharer = { show, copies, shell: { showItemInFolder: vi.fn() } };
  const uris = [uriOf(...deep, "Skript.pdf"), uriOf("documents", "Folien 1.pdf")];
  expect(await shareDocuments([join(base, "documents")], sharer, uris)).toBe(2);
  const [long = "", short] = show.mock.calls[0]?.[0].files ?? [];
  expect(join(base, ...deep, "Skript.pdf").length).toBeGreaterThan(259);
  expect(long.length).toBeLessThan(260);
  expect([basename(long), readFileSync(long, "utf8")]).toEqual(["Skript.pdf", "deep"]);
  expect(short).toBe(join(base, "documents", "Folien 1.pdf"));
});

it("shows them in Explorer where Windows has no share window", async () => {
  const shown: string[] = [];
  const shell = { showItemInFolder: (path: string) => void shown.push(basename(path)) };
  const folders = [join(base, "documents")];
  expect(await shareDocuments(folders, { show: null, copies, shell }, chosen())).toBe(2);
  const show = () => Promise.reject(new Error("helper failed"));
  expect(await shareDocuments(folders, { show, copies, shell }, chosen())).toBe(2);
  expect(shown).toEqual(["Folien 1.pdf", "Folien 1.pdf"]);
});

it("hands out nothing from outside the student's folder", async () => {
  const show = vi.fn(async () => "");
  const sharing = shareDocuments([join(base, "documents")], { show, copies, shell: { showItemInFolder: vi.fn() } }, [
    ...chosen(),
    uriOf("outside.txt"),
  ]);
  await expect(sharing).rejects.toThrow("path refused");
  expect(show).not.toHaveBeenCalled();
});

it("ends the share before only once the new window is there, which Windows otherwise never opens", async () => {
  const programs = [0, 1, 2].map(() =>
    Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), kill: vi.fn() }),
  );
  for (const program of programs) vi.mocked(spawn).mockReturnValueOnce(program as never);
  const [first, second, third] = programs as [(typeof programs)[0], (typeof programs)[0], (typeof programs)[0]];
  const show = shareWindow(() => ({ getNativeWindowHandle: () => Buffer.alloc(8) }) as never);
  const share = () => show?.({ title: "x", files: [] });

  const one = share();
  first.stdout.write("open");
  await one;
  const two = share();
  expect(first.kill).not.toHaveBeenCalled();
  second.stdout.write("open");
  await two;
  expect(first.kill).toHaveBeenCalledOnce();

  const failing = share();
  third.emit("exit", 1);
  await expect(failing).rejects.toThrow("no share window");
  expect(second.kill).not.toHaveBeenCalled();
});
