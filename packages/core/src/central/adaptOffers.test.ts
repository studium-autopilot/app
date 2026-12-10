import { describe, expect, it } from "vitest";
import { readCentralFile } from "./read";

const talk = {
  id: "vortrag-101",
  kategorie: "vortrag",
  reihe: "Studium Generale",
  titel: "Ein Vortrag über Märkte",
  datum: "2026-11-10",
  von: "18:15",
  bis: "19:45",
  ort: "Hörsaal 1",
  url: "https://uni-tuebingen.de/k/101/",
  gruppe: "studium-generale",
  thema: "engagement",
};

const read = (angebote: unknown[]) => {
  const file = readCentralFile("angebote.json", { schema: 1, stand: "2026-11-09", angebote }, () => true);
  if (!file.ok) throw new Error(file.reason);
  return file.data;
};

describe("angebote.json: only the talks, as voluntary events of their group", () => {
  it("reads a talk with its group and topic", () => {
    expect(read([talk])).toEqual([
      {
        id: "central:angebote:vortrag-101",
        source: "central",
        title: "Ein Vortrag über Märkte",
        category: "event",
        start: "2026-11-10",
        startMinute: 1095,
        endMinute: 1185,
        place: "Hörsaal 1",
        groupId: "studium-generale",
        topic: "engagement",
        optional: true,
        estimated: false,
        resit: false,
        interimTest: false,
        sourceUrl: "https://uni-tuebingen.de/k/101/",
        cancelled: false,
      },
    ]);
  });

  it("leaves out library courses, sport and the Welcome Center", () => {
    const others = ["ub", "sport", "welcome"].map((kategorie, i) => ({ ...talk, id: `${kategorie}-${i}`, kategorie }));
    expect(read([talk, ...others]).map((e) => e.id)).toEqual(["central:angebote:vortrag-101"]);
  });

  it("takes the registration window, says online without a place, and ignores an unknown group or topic", () => {
    const [event] = read([
      { ...talk, ort: "", online: true, gruppe: "Nicht Klein", thema: "party", anmeldung: { ab: "2026-11-01", bis: "2026-11-09T23:59" } },
    ]);
    expect(event).toMatchObject({ place: "online", registration: { from: "2026-11-01", until: "2026-11-09", untilMinute: 1439 } });
    expect(event).not.toHaveProperty("groupId");
    expect(event).not.toHaveProperty("topic");
  });

  it("names the room and online for a hybrid talk, online once", () => {
    const places = read([
      { ...talk, id: "vortrag-1", ort: "Hörsaal 21, Kupferbau, Hölderlinstr. 5", online: true },
      { ...talk, id: "vortrag-2", ort: "online per Zoom", online: true },
      { ...talk, id: "vortrag-3", ort: "Hörsaal 21", online: false },
    ]).map((e) => e.place);
    expect(places).toEqual(["Hörsaal 21, Kupferbau, Hölderlinstr. 5 · online", "online per Zoom", "Hörsaal 21"]);
  });

  it("drops a talk that links outside the university or ends before it starts", () => {
    const bad = [
      { ...talk, id: "vortrag-1", url: "https://www.ffwtuebingen.de/x" },
      { ...talk, id: "vortrag-2", von: "19:00", bis: "18:00" },
      { ...talk, id: "vortrag-3", anmeldung: { ab: "morgen" } },
    ];
    expect(read(bad)).toEqual([]);
  });
});
