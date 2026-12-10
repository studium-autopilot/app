import { afterEach, describe, expect, it, vi } from "vitest";

const picked = vi.hoisted(() => ({ result: null as unknown }));
vi.mock("expo-document-picker", () => ({ getDocumentAsync: async () => picked.result }));

import { pickFiles, pickUploads } from "./pickFiles.web";

/** A file the browser's chooser hands over, at a `blob:` address. */
const asset = (name: string, text: string, type = "text/plain") => {
  const file = new File([text], name, { type });
  return { uri: `blob:http://local/${name}`, name, mimeType: type, size: file.size, file, lastModified: 0 };
};

afterEach(() => vi.restoreAllMocks());

describe("pickFiles on web", () => {
  it("reads the chosen files' bytes from the browser's File and lets their addresses go", async () => {
    const revoked = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    picked.result = { canceled: false, assets: [asset("Notizen.txt", "Hallo"), asset("Folien.pdf", "%PDF", "")] };
    const { files, tooLarge } = await pickFiles(1000);
    expect(tooLarge).toEqual([]);
    expect(files.map((file) => [file.name, file.mimeType, new TextDecoder().decode(file.bytes)])).toEqual([
      ["Notizen.txt", "text/plain", "Hallo"],
      ["Folien.pdf", "application/octet-stream", "%PDF"],
    ]);
    expect(revoked.mock.calls.map(([uri]) => uri)).toEqual(["blob:http://local/Notizen.txt", "blob:http://local/Folien.pdf"]);
  });

  it("names a file over the limit without reading it", async () => {
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const big = asset("Gross.bin", "x".repeat(30));
    const read = vi.spyOn(big.file, "arrayBuffer");
    picked.result = { canceled: false, assets: [big, asset("Klein.txt", "ok")] };
    const { files, tooLarge } = await pickFiles(10);
    expect(tooLarge).toEqual(["Gross.bin"]);
    expect(files.map((file) => file.name)).toEqual(["Klein.txt"]);
    expect(read).not.toHaveBeenCalled();
  });

  it("reads a file without a browser File from its address", async () => {
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const fetched = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("aus der Adresse"));
    const { file: _, ...bare } = asset("Ohne.txt", "aus der Adresse");
    picked.result = { canceled: false, assets: [bare] };
    const { files } = await pickFiles(1000);
    expect(fetched).toHaveBeenCalledWith("blob:http://local/Ohne.txt");
    expect(new TextDecoder().decode(files[0]?.bytes)).toBe("aus der Adresse");
  });

  it("is empty when cancelled", async () => {
    picked.result = { canceled: true, assets: null };
    expect(await pickFiles(1000)).toEqual({ files: [], tooLarge: [] });
    expect(await pickUploads()).toEqual([]);
  });
});

describe("pickUploads on web", () => {
  it("hands over the chosen files' addresses and names, unread", async () => {
    picked.result = { canceled: false, assets: [asset("Scan.pdf", "%PDF")] };
    expect(await pickUploads()).toEqual([{ uri: "blob:http://local/Scan.pdf", name: "Scan.pdf" }]);
  });
});
