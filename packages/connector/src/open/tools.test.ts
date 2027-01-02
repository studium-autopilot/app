/** The public endpoint's tools over the demo's central data: no token, no student, the central data's time as `as_of`. */
import { describe, expect, it } from "vitest";
import { createMcpHandler } from "../mcp/server";
import { createMensaSource } from "../mensa";
import { callTool, DEMO_CENTRAL, errorOf, fixedClock, request } from "../testing";
import { centralFromFiles } from "./central";
import { OPEN } from "./tools";

function openHandler(central = centralFromFiles(DEMO_CENTRAL, fixedClock())) {
  return createMcpHandler({
    auth: null,
    endpoint: () => OPEN,
    mensa: createMensaSource({ session: null as never, clock: fixedClock() }),
    central,
    clock: fixedClock(),
    version: "test",
  });
}

describe("/open/mcp", () => {
  it("answers without a token and never with 401", async () => {
    const handle = openHandler();
    const response = await handle(
      request({
        url: "http://localhost:8787/open/mcp",
        headers: { "mcp-protocol-version": "2025-06-18" },
        body: { jsonrpc: "2.0", id: 1, method: "tools/list" },
      }),
    );
    expect(response.status).toBe(200);
  });

  it("dates: central exams and registration windows, filtered by module, as of the central data", async () => {
    const result = (await callTool(openHandler(), "dates", { days: 180 })).structuredContent as {
      as_of: unknown;
      dates: { kind: string; module?: string }[];
    };
    expect(result.as_of).toEqual({ source: "central", fetched: "2026-11-16T14:02+01:00" });
    expect(result.dates.some((row) => row.kind === "exam")).toBe(true);
    const module = result.dates.find((row) => row.module !== undefined)?.module as string;
    const filtered = (await callTool(openHandler(), "dates", { days: 180, module })).structuredContent as {
      dates: { module?: string }[];
    };
    expect(filtered.dates.length).toBeGreaterThan(0);
    expect(filtered.dates.every((row) => row.module === module)).toBe(true);
    expect(JSON.stringify(filtered)).not.toMatch(/"done"|"registered":true/);
  });

  it("dates: Wirtschaftswissenschaft's and the university's only, no other department's", async () => {
    const date = (id: string, gruppe: string, kategorie: string) => ({
      ...{ id, titel: `Prüfungsanmeldung ${id}`, datum: "2026-12-07", bis: "", uhrzeit: "", ort: "", kategorie },
      ...{ status: "offiziell", code: "", gruppe, quelle_url: "", quelle_text: "", info: "", geprueft: "2026-11-01" },
    });
    const termine = DEMO_CENTRAL["termine.json"] as { termine: object[] };
    const quellen = DEMO_CENTRAL["quellen.json"] as { gruppen: object[] };
    const group = { id: "pruefungsamt-erfunden", name: "Erfunden", art: "uni", fachbereich: "erfunden", kanaele: [] };
    // Groups only the file knows: their dates show that it is read, not the app's own list.
    const wiwi = { ...group, id: "erfunden-wiwi", fachbereich: "wiwi" };
    const everyone = { ...group, id: "erfunden-alle", fachbereich: "alle" };
    const files = {
      ...DEMO_CENTRAL,
      "termine.json": {
        ...termine,
        termine: [
          date("eigene", "pruefungsamt", "Frist"),
          date("uni", "universitaet", "Veranstaltung"),
          date("eigene-neu", wiwi.id, "Frist"),
          date("uni-neu", everyone.id, "Frist"),
          date("fremde", group.id, "Frist"),
          date("fremde-klausur", group.id, "Prüfung"),
          date("fremde-phase", group.id, "Lehre"),
          date("unbekannt", "gruppe-ohne-eintrag", "Frist"),
        ],
      },
    };
    const listed = async (sources: unknown) => {
      const central = centralFromFiles({ ...files, "quellen.json": sources }, fixedClock());
      const result = (await callTool(openHandler(central), "dates", { days: 60 })).structuredContent as {
        dates: { id: string }[];
      };
      return result.dates.map((row) => row.id).sort();
    };
    const own = ["central:eigene", "central:uni"];
    const gruppen = [...quellen.gruppen, group, wiwi, everyone];
    const listedByFile = ["central:eigene", "central:eigene-neu", "central:uni", "central:uni-neu"];
    expect(await listed({ ...quellen, gruppen })).toEqual(listedByFile);
    expect(await listed(undefined)).toEqual(own);
  });

  it("timetable: needs a module, names close ones for a wrong one, and lists every group's lessons", async () => {
    expect(errorOf(await callTool(openHandler(), "timetable")).code).toBe("invalid_argument");
    const wrong = errorOf(await callTool(openHandler(), "timetable", { module: "Q999" }));
    expect(wrong.code).toBe("unknown_module");
    const result = (await callTool(openHandler(), "timetable", { module: "S100", days: 14 })).structuredContent as {
      lessons: { module?: string; source: string }[];
      from: string;
      to: string;
    };
    expect([result.from, result.to]).toEqual(["2026-11-16", "2026-11-29"]);
    expect(result.lessons.length).toBeGreaterThan(0);
    expect(result.lessons.every((lesson) => lesson.module === "S100" && lesson.source === "central")).toBe(true);
  });

  it("says upstream_unavailable when the central data can't be had", async () => {
    const handle = openHandler({ load: async () => ({ kind: "unavailable" }) });
    expect(errorOf(await callTool(handle, "dates")).code).toBe("upstream_unavailable");
  });
});
