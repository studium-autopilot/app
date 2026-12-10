import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DesktopBridge } from "./desktopBridge";
import { ADD_CHUNK_BYTES, createDesktopFiles, fileUri } from "./desktopFiles";

/** The main process's files as far as "Datei hinzufügen" goes: what each call did, and which paths exist. */
function fakeMain(options: { failMove?: boolean; existing?: string[] } = {}) {
  const calls: string[] = [];
  const chunks: number[] = [];
  const existing = new Set(options.existing ?? []);
  const files = {
    exists: async (path: string) => existing.has(path),
    openWriter: async (path: string) => (calls.push(`open ${path}`), 1),
    writeChunk: async (_writer: number, bytes: Uint8Array) => void chunks.push(bytes.length),
    closeWriter: async () => void calls.push("close"),
    move: async (from: string, to: string) => {
      if (options.failMove) throw new Error("disk full");
      calls.push(`move ${from} → ${to}`);
      existing.add(to);
    },
    remove: async (path: string) => void calls.push(`remove ${path}`),
  };
  const bridge = { files, documentsFolder: "C:\\Users\\s\\Documents\\Studium Autopilot", attachmentsFolder: "" } as unknown as DesktopBridge;
  return { fs: createDesktopFiles(bridge), calls, chunks };
}

/** The browser's `blob:` address of a picked file of `size` bytes. */
function picked(size: number): string {
  vi.stubGlobal("fetch", async (url: string) => (url === "blob:app://studium/1" ? new Response(new Blob([new Uint8Array(size)])) : Promise.reject(new Error("no"))));
  vi.stubGlobal("URL", { ...URL, revokeObjectURL: () => undefined });
  return "blob:app://studium/1";
}

afterEach(() => vi.unstubAllGlobals());

describe("Datei hinzufügen in the Windows app (F6)", () => {
  it("writes the picked file into the app's temporary folder in chunks, then moves it into the module's folder", async () => {
    const { fs, calls, chunks } = fakeMain();
    await fs.addFile(picked(2 * ADD_CHUNK_BYTES + 5), "Documents/B180 Bilanzierung/Eigene Dateien/Probeklausur.pdf");
    expect(chunks).toEqual([ADD_CHUNK_BYTES, ADD_CHUNK_BYTES, 5]);
    const staged = calls[0]?.slice("open ".length) ?? "";
    expect(staged).toMatch(/^tmp\/eigene\/[0-9a-f]{16}$/);
    expect(calls).toEqual([`open ${staged}`, "close", `move ${staged} → Documents/B180 Bilanzierung/Eigene Dateien/Probeklausur.pdf`]);
  });

  it("never writes onto a file there, nor outside the student's folder, nor from anywhere but the chooser", async () => {
    const { fs, calls } = fakeMain({ existing: ["Documents/B180/Probeklausur.pdf"] });
    await expect(fs.addFile(picked(3), "Documents/B180/Probeklausur.pdf")).rejects.toThrow("taken");
    await expect(fs.addFile(picked(3), "tmp/x.pdf")).rejects.toThrow("outside");
    await expect(fs.addFile("file:///C:/Windows/win.ini", "Documents/B180/win.ini")).rejects.toThrow("blob:");
    expect(calls).toEqual([]);
  });

  it("adds one file at a time: a second add of the same name, started before the first is in place, is refused", async () => {
    const { fs, calls } = fakeMain();
    const target = "Documents/B180/Eigene Dateien/Probeklausur.pdf";
    const first = fs.addFile(picked(3), target);
    const second = fs.addFile(picked(3), target);
    await expect(first).resolves.toBeUndefined();
    await expect(second).rejects.toThrow("taken");
    expect(calls.filter((call) => call.startsWith("move"))).toHaveLength(1);
  });

  it("removes what it wrote when the move fails, so the temporary folder keeps no copy", async () => {
    const { fs, calls } = fakeMain({ failMove: true });
    await expect(fs.addFile(picked(3), "Documents/B180/Probeklausur.pdf")).rejects.toThrow("disk full");
    const staged = calls[0]?.slice("open ".length) ?? "";
    expect(calls).toEqual([`open ${staged}`, "close", `remove ${staged}`]);
  });
});

describe("the Windows app's file URIs", () => {
  it("name a file on a drive under file:///", () => {
    expect(fileUri("C:\\Users\\s\\Documents\\Studium Autopilot", ["B180", "Folien 1.pdf"])).toBe(
      "file:///C:/Users/s/Documents/Studium%20Autopilot/B180/Folien%201.pdf",
    );
  });

  it("keep a share's host: Documents redirected to \\\\server\\share opens there, not under a drive named after the server", () => {
    const uri = fileUri("\\\\fs01\\home$\\s\\Studium Autopilot", ["B180", "Folien.pdf"]);
    expect(uri).toBe("file://fs01/home%24/s/Studium%20Autopilot/B180/Folien.pdf");
    expect(new URL(uri).host).toBe("fs01");
    expect(fileURLToPath(uri, { windows: true })).toBe("\\\\fs01\\home$\\s\\Studium Autopilot\\B180\\Folien.pdf");
  });
});
