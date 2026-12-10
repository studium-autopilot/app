import { describe, expect, it } from "vitest";
import { knownEntry, knownTexts, textSource } from "./licenses-known.mjs";

const LIST = {
  packages: [
    { name: "Studium Autopilot", version: "", license: "MIT", text: 0 },
    { name: "expo-file-system", version: "19.0.1", license: "MIT", text: 1 },
    { name: "Electron", version: "39.2.0", license: "MIT", text: 0, windows: true },
    { name: "Chromium", version: "142.0.1", license: "BSD-3-Clause", text: 2, windows: true },
  ],
  texts: ["MIT text", "Expo's MIT text", "BSD text"],
};

describe("the committed list's texts", () => {
  it("are found by package and version", () => {
    const known = knownTexts(LIST);
    expect(known.get("expo-file-system@19.0.1")).toBe("Expo's MIT text");
    expect(known.get("expo-file-system@19.0.2")).toBeUndefined();
    expect(knownTexts(null).size).toBe(0);
    expect(knownEntry(LIST, "Chromium")).toMatchObject({ version: "142.0.1", text: "BSD text" });
  });

  // Checks downloaded every text a package ships without a file, some from a repo's moving HEAD: GitHub's rate limits failed the
  // check, and a changed HEAD changed the list without any dependency changing.
  it("are taken instead of a download, and --offline downloads nothing", async () => {
    const asked = [];
    const fetch = async (...paths) => {
      asked.push(paths);
      return "downloaded";
    };
    const online = textSource(knownTexts(LIST), { offline: false, fetch, list: "licenses.json" });
    expect(await online("expo-file-system", "19.0.1", "expo/expo/HEAD/LICENSE")).toBe("Expo's MIT text");
    expect(asked).toEqual([]);
    expect(await online("expo-new", "1.0.0", "expo/expo/v1.0.0/LICENSE")).toBe("downloaded");
    expect(asked).toEqual([["expo/expo/v1.0.0/LICENSE"]]);

    const offline = textSource(knownTexts(LIST), { offline: true, fetch, list: "licenses.json" });
    expect(await offline("Chromium", "142.0.1")).toBe("BSD text");
    await expect(offline("expo-new", "1.0.0", "x")).rejects.toThrow(/expo-new@1\.0\.0: not in licenses\.json yet, and --offline downloads nothing/);
    expect(asked).toHaveLength(1);
  });
});
