import { describe, expect, it } from "vitest";
import { readCentralFile } from "./read";
import { parseSourcesFile } from "./schemas/sources";

const group = {
  id: "fachschaft",
  name: "Freie Fachschaft",
  art: "fachschaft",
  kanaele: [
    { art: "web", status: "geprueft", zuletzt: "2026-11-09" },
    { art: "instagram", status: "bald" },
  ],
};

const read = (gruppen: unknown[]) => {
  const file = readCentralFile("quellen.json", { schema: 1, stand: "2026-11-09", gruppen }, () => true);
  if (!file.ok) throw new Error(file.reason);
  return file.data;
};

describe("quellen.json: the groups a student can follow", () => {
  it("reads a group with its channels", () => {
    expect(read([group, { id: "uni", name: "Universität Tübingen", art: "uni", kanaele: [{ art: "rundmail", status: "gestoert" }] }])).toEqual([
      {
        id: "fachschaft",
        name: "Freie Fachschaft",
        kind: "studentCouncil",
        channels: [
          { kind: "web", status: "checked", lastRead: "2026-11-09" },
          { kind: "instagram", status: "soon" },
        ],
      },
      { id: "uni", name: "Universität Tübingen", kind: "university", channels: [{ kind: "circular", status: "disturbed" }] },
    ]);
  });

  it("keeps a group without channels: nothing of it is read yet", () => {
    expect(read([{ ...group, kanaele: [] }])[0]?.channels).toEqual([]);
  });

  it("skips a channel it doesn't know or has seen, and a reading day on a planned one; the group stays", () => {
    const [read1] = read([
      {
        ...group,
        kanaele: [
          { art: "tiktok", status: "geprueft" },
          { art: "web", status: "unklar" },
          { art: "web", status: "gestoert", zuletzt: "2026-11-01" },
          { art: "web", status: "geprueft" },
          { art: "instagram", status: "bald", zuletzt: "2026-11-09" },
        ],
      },
    ]);
    expect(read1?.channels).toEqual([
      { kind: "web", status: "disturbed", lastRead: "2026-11-01" },
      { kind: "instagram", status: "soon" },
    ]);
  });

  it("reads a group's websites in the file's order", () => {
    const [fachschaft] = read([
      {
        ...group,
        webseiten: [
          { url: "https://www.ffwtuebingen.de/", titel: "Startseite" },
          { url: "https://www.ffwtuebingen.de/blank-3", titel: "  Aktuelles " },
        ],
      },
    ]);
    expect(fachschaft?.websites).toEqual([
      { url: "https://www.ffwtuebingen.de/", title: "Startseite" },
      { url: "https://www.ffwtuebingen.de/blank-3", title: "Aktuelles" },
    ]);
  });

  it("reads a group without websites as before: no websites at all", () => {
    expect(read([group])[0]).not.toHaveProperty("websites");
    expect(read([{ ...group, webseiten: [] }])[0]).not.toHaveProperty("websites");
  });

  it("ignores keys it doesn't know, on the file, a group, a channel and a website; nothing is dropped", () => {
    const file = {
      schema: 1,
      stand: "2026-11-20",
      neu: { irgendwas: true },
      gruppen: [
        {
          ...group,
          logo: "https://example.org/logo.png",
          kanaele: [{ art: "web", status: "geprueft", zuletzt: "2026-11-09", seiten: 3 }],
          webseiten: [{ url: "https://www.ffwtuebingen.de/", titel: "Startseite", sprache: "de" }],
        },
      ],
    };
    const parsed = parseSourcesFile(file);
    if (!parsed.ok) throw new Error(parsed.reason);
    expect(parsed.list.rejected).toEqual([]);
    const read1 = readCentralFile("quellen.json", file, () => true);
    if (!read1.ok) throw new Error(read1.reason);
    expect(read1.data).toEqual([
      {
        id: "fachschaft",
        name: "Freie Fachschaft",
        kind: "studentCouncil",
        channels: [{ kind: "web", status: "checked", lastRead: "2026-11-09" }],
        websites: [{ url: "https://www.ffwtuebingen.de/", title: "Startseite" }],
      },
    ]);
  });

  it("skips a website it can't open or name, and one it has seen; the group and its other websites stay", () => {
    const [fachschaft] = read([
      {
        ...group,
        webseiten: [
          { url: "http://www.ffwtuebingen.de/", titel: "Ohne https" },
          { url: "https://ffwtuebingen.example.org/", titel: "Fremder Host" },
          { url: "https://wordpress.com/irgendwer", titel: "Fremder Blog" },
          { url: "https://user@www.ffwtuebingen.de/", titel: "Mit Benutzer" },
          { url: "https://www.ffwtuebingen.de/", titel: "" },
          { url: "https://www.ffwtuebingen.de/", titel: "x".repeat(61) },
          { titel: "Ohne Adresse" },
          "https://www.ffwtuebingen.de/",
          { url: "https://www.ffwtuebingen.de/", titel: "Startseite" },
          { url: "https://www.ffwtuebingen.de/", titel: "Noch einmal" },
          { url: "https://rethinkingtue.wordpress.com/", titel: "Blog" },
        ],
      },
    ]);
    expect(fachschaft?.channels).toHaveLength(2);
    expect(fachschaft?.websites).toEqual([
      { url: "https://www.ffwtuebingen.de/", title: "Startseite" },
      { url: "https://rethinkingtue.wordpress.com/", title: "Blog" },
    ]);
  });

  it("keeps at most five websites, and none when webseiten is no list", () => {
    const many = ["a", "b", "c", "d", "e", "f"].map((page) => ({ url: `https://uni-tuebingen.de/${page}/`, titel: page }));
    expect(read([{ ...group, webseiten: many }])[0]?.websites?.map((w) => w.title)).toEqual(["a", "b", "c", "d", "e"]);
    const [noList] = read([{ ...group, webseiten: { url: "https://www.ffwtuebingen.de/", titel: "Startseite" } }]);
    expect(noList?.id).toBe("fachschaft");
    expect(noList).not.toHaveProperty("websites");
  });

  it("drops a group without a known kind or a usable id and name", () => {
    const parsed = parseSourcesFile({
      schema: 1,
      gruppen: [{ ...group, id: "a", art: "verein" }, { ...group, id: "Nicht Klein" }, { ...group, id: "b", name: "" }, group],
    });
    if (!parsed.ok) throw new Error(parsed.reason);
    expect(parsed.list.entries.map((g) => g.id)).toEqual(["fachschaft"]);
    expect(parsed.list.rejected.map((r) => r.code)).toEqual(["kind", "id", "missing"]);
  });
});
