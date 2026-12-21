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
