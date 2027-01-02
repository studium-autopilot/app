import { EventEmitter } from "node:events";
import { expect, it } from "vitest";
import { createPdfTexts, type PdfProcess } from "./pdfText";

/** A reader that answers a path with itself, hangs on "hang" and dies on "crash". */
class FakeReader extends EventEmitter implements PdfProcess {
  killed = false;
  postMessage(path: string) {
    if (path === "crash") setImmediate(() => this.emit("exit"));
    else if (path !== "hang") setImmediate(() => this.emit("message", [path]));
  }
  kill() {
    this.killed = true;
    setImmediate(() => this.emit("exit"));
    return true;
  }
}

function rig(limits: { timeMs: number; idleMs: number }) {
  const readers: FakeReader[] = [];
  const texts = createPdfTexts(() => {
    const reader = new FakeReader();
    readers.push(reader);
    return reader;
  }, limits);
  return { readers, texts };
}

it("gives up a PDF that hangs or crashes the reader, and reads those after it in a new process", async () => {
  const { readers, texts } = rig({ timeMs: 50, idleMs: 60_000 });
  expect(await Promise.all(["a", "hang", "b", "crash", "c", "d"].map((path) => texts.read(path)))).toEqual([
    ["a"],
    null,
    ["b"],
    null,
    ["c"],
    ["d"],
  ]);
  expect(readers.map((reader) => reader.killed)).toEqual([true, true, false]);
  texts.close();
  expect(readers[2]?.killed).toBe(true);
});

it("ends the process once nothing was asked for a while", async () => {
  const { readers, texts } = rig({ timeMs: 60_000, idleMs: 20 });
  await texts.read("a");
  await expect.poll(() => readers[0]?.killed).toBe(true);
  expect(await texts.read("b")).toEqual(["b"]);
  expect(readers).toHaveLength(2);
  texts.close();
});
