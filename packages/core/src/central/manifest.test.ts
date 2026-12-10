import { describe, expect, it } from "vitest";
import { parseExamPeriods } from "./schemas/semester";
import { isAllowedLink, linkHost, SOURCE_LINK_DOMAINS } from "./fields";
import { parseManifest } from "./schemas/manifest";

describe("links", () => {
  it.each([
    ["https://alma.uni-tuebingen.de/x?a=1", true],
    ["https://www.ffwtuebingen.de/blank-3", true],
    ["https://uni-tuebingen.de", true],
    ["https://uni-tuebingen.de.evil.example/x", false],
    ["https://evil-uni-tuebingen.de/", false],
    ["https://user@uni-tuebingen.de/", false],
    ["https://uni-tuebingen.de:8443/", false],
    ["https://evil.example\\@uni-tuebingen.de/", false],
    ["https://uni-tuebingen.de/a b", false],
    ["https://uni-tuebingen.de/\"onclick", false],
    ["https://uni..tuebingen.de/", false],
    [`https://uni-tuebingen.de/a${String.fromCharCode(1)}b`, false],
    ["javascript:alert(1)//uni-tuebingen.de", false],
    [`https://uni-tuebingen.de/${"a".repeat(500)}`, false],
  ])("%s → %s", (url, ok) => {
    expect(isAllowedLink(url, SOURCE_LINK_DOMAINS)).toBe(ok);
  });

  it("names a link's host as isAllowedLink reads it, nothing for what it can't read", () => {
    expect(linkHost("https://WWW.FfwTuebingen.de/blank-3?x=1#a")).toBe("www.ffwtuebingen.de");
    expect(linkHost("https://uni-tuebingen.de")).toBe("uni-tuebingen.de");
    expect(linkHost("https://user@uni-tuebingen.de/")).toBeUndefined();
    expect(linkHost("http://uni-tuebingen.de/")).toBeUndefined();
    expect(linkHost("mailto:a@uni-tuebingen.de")).toBeUndefined();
  });
});

describe("manifest.json", () => {
  const MANIFEST = {
    schema: 1,
    erstellt: "2026-10-15T09:40:12Z",
    dateien: { "termine.json": { sha256: "a".repeat(64), groesse: 10 }, "neu.json": { x: 1 } },
    plugin_aktuell: "0.1.0",
    hinweis: "",
    pause: false,
  };

  it("reads files, notice and pause, and ignores fields the app doesn't use", () => {
    expect(parseManifest({ ...MANIFEST, hinweis: " Wartung\u200B heute ", pause: "ja", abdeckung: { stand: "2026-10-20", module: ["B110"] } })).toEqual({
      ok: true,
      manifest: { files: { "termine.json": { sha256: "a".repeat(64), size: 10 } }, paused: false, notice: "Wartung heute" },
    });
    expect(parseManifest({ ...MANIFEST, pause: true })).toMatchObject({ ok: true, manifest: { paused: true } });
  });

  it.each([
    [{ ...MANIFEST, schema: 2 }, "schema-version"],
    [{ ...MANIFEST, erstellt: "gestern" }, "created"],
    [{ ...MANIFEST, dateien: [] }, "files"],
    [{ ...MANIFEST, dateien: { "termine.json": { sha256: "xyz", groesse: 10 } } }, "file-entry"],
    [{ ...MANIFEST, dateien: { "kapitel.json": { sha256: "a".repeat(64), groesse: 600_000 } } }, "file-entry"],
    [{ ...MANIFEST, dateien: { "termine.json": { sha256: "a".repeat(64), groesse: 1.5 } } }, "file-entry"],
    ["manifest", "not-object"],
  ])("rejects %#", (json, reason) => {
    expect(parseManifest(json)).toEqual({ ok: false, reason });
  });
});

describe("semester.json exam periods", () => {
  it("maps sittings and drops a bad period on its own", () => {
    const period = { art: "Nachholtermin", semester: "SS 2027", von: "2027-09-27", bis: "2027-10-08", status: "geschätzt" };
    const parsed = parseExamPeriods({ schema: 1, semester: [], pruefungsphasen: [period, { ...period, art: "Zwischentest" }, { ...period, bis: "2027-09-01" }] });
    if (!parsed.ok) throw new Error(parsed.reason);
    expect(parsed.list.entries).toEqual([{ semester: "SS 2027", sitting: "resit", start: "2027-09-27", end: "2027-10-08", estimated: true }]);
    expect(parsed.list.rejected.map((r) => r.code)).toEqual(["sitting", "end-before-start"]);
  });
});
