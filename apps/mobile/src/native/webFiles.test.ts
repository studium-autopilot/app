import { afterEach, describe, expect, it, vi } from "vitest";
import { createWebFiles } from "./webFiles";

const files = () => createWebFiles(async (bytes) => `sha-${bytes.length}`);
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

afterEach(() => vi.restoreAllMocks());

describe("the web's files: adding a picked file", () => {
  it("reads the file at the chooser's blob: address into the student's folder and lets the address go", async () => {
    const fetched = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("%PDF Altklausur"));
    const revoked = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const fs = files();
    await fs.addFile("blob:http://local/scan", "Documents/B180 Buchführung/Altklausur.pdf");
    expect(fetched).toHaveBeenCalledWith("blob:http://local/scan");
    expect(text(await fs.readBytes("Documents/B180 Buchführung/Altklausur.pdf"))).toBe("%PDF Altklausur");
    expect(await fs.list("Documents/B180 Buchführung")).toEqual([{ name: "Altklausur.pdf", directory: false }]);
    expect(revoked).toHaveBeenCalledWith("blob:http://local/scan");
  });

  it("refuses a taken name, a path outside the student's folder and any other address, reading nothing", async () => {
    const fetched = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("neu"));
    const fs = files();
    await fs.writeBytes("Documents/B180/Alt.pdf", new TextEncoder().encode("alt"));
    await expect(fs.addFile("blob:http://local/a", "Documents/B180/Alt.pdf")).rejects.toThrow("the name is taken");
    await expect(fs.addFile("blob:http://local/a", "Documents/B180")).rejects.toThrow("the name is taken");
    await expect(fs.addFile("blob:http://local/a", "tmp/x.pdf")).rejects.toThrow("outside the student's folder");
    await expect(fs.addFile("https://example.org/x.pdf", "Documents/B180/x.pdf")).rejects.toThrow("only a picked file's blob: address");
    expect(fetched).not.toHaveBeenCalled();
    expect(text(await fs.readBytes("Documents/B180/Alt.pdf"))).toBe("alt");
  });
});
