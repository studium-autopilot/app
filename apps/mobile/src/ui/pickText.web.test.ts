import { afterEach, describe, expect, it, vi } from "vitest";

const picked = vi.hoisted(() => ({ result: null as unknown, options: [] as unknown[] }));
vi.mock("expo-document-picker", () => ({
  getDocumentAsync: async (options: unknown) => {
    picked.options.push(options);
    return picked.result;
  },
}));

import { pickText, pickTexts } from "./pickText.web";

/** A file the browser's chooser hands over, at a `blob:` address. */
const asset = (name: string, text: string) => {
  const file = new File([text], name, { type: "text/plain" });
  return { uri: `blob:http://local/${name}`, name, mimeType: "text/plain", size: file.size, file, lastModified: 0 };
};

afterEach(() => {
  vi.restoreAllMocks();
  picked.options = [];
});

describe("pickText on web", () => {
  it("reads the chosen file's text from the browser's File and lets its address go", async () => {
    const revoked = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    picked.result = { canceled: false, assets: [asset("Karten.txt", "Was ist ein Konto? :: Eine Rechnung")] };
    expect(await pickText()).toEqual({ name: "Karten.txt", text: "Was ist ein Konto? :: Eine Rechnung" });
    expect(revoked).toHaveBeenCalledWith("blob:http://local/Karten.txt");
    expect(picked.options).toEqual([{ type: ["text/*", "public.plain-text", "public.text", "*/*"], copyToCacheDirectory: true }]);
  });

  it("reads a file without a browser File from its address", async () => {
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const fetched = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("Bilanz :: Gegenüberstellung"));
    const { file: _, ...bare } = asset("Ohne.txt", "");
    picked.result = { canceled: false, assets: [bare] };
    expect(await pickText()).toEqual({ name: "Ohne.txt", text: "Bilanz :: Gegenüberstellung" });
    expect(fetched).toHaveBeenCalledWith("blob:http://local/Ohne.txt");
  });

  it("is nothing when cancelled or nothing was chosen", async () => {
    picked.result = { canceled: true, assets: null };
    expect(await pickText()).toBeNull();
    expect(await pickTexts()).toEqual([]);
    picked.result = { canceled: false, assets: [] };
    expect(await pickText()).toBeNull();
  });
});

describe("pickTexts on web", () => {
  it("reads every chosen file, in the chooser's order", async () => {
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    picked.result = { canceled: false, assets: [asset("Deck.md", "# B180"), asset("Log.md", "- 2026-11-16")] };
    expect(await pickTexts()).toEqual([
      { name: "Deck.md", text: "# B180" },
      { name: "Log.md", text: "- 2026-11-16" },
    ]);
  });
});
