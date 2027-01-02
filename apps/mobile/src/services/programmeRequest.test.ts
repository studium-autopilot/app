import { afterEach, describe, expect, it } from "vitest";
import { OTHER_PROGRAMME, publishedCalendar } from "@studium-autopilot/core";
import type { ProgrammeRequest } from "../data/deviceRepo";
import { openRuntime } from "./openRuntime";
import { askForProgramme, requestableProgramme, sendProgrammeRequest } from "./programmeRequest";
import { setDevice, type Runtime } from "./runtime";
import { createSnapshotBuilder } from "./snapshot";
import { writeProfile } from "./studyActions";
import { closeRuntime } from "./sync/testing/hookedRuntime";
import { createTestEnvironment } from "./testing/nodeDeps";

const T0 = Date.UTC(2026, 11, 12, 10, 0);

describe("requestableProgramme", () => {
  it("sends only a programme of the university's list that the app doesn't have", () => {
    expect(requestableProgramme("M.A. Cultures of the Global South")).toBe("M.A. Cultures of the Global South");
    // The app has it: picking it leads to its setup, never to a request.
    expect(requestableProgramme("B.Sc. Economics and Business Administration")).toBeNull();
  });

  it("refuses a typed name, as the first versions sent them (11.12.: a request named a programme Tübingen doesn't have)", () => {
    expect(requestableProgramme("Biotechnologie")).toBeNull();
    expect(requestableProgramme("m.a. cultures of the global south")).toBeNull();
    expect(requestableProgramme("")).toBeNull();
  });
});

describe("sendProgrammeRequest", () => {
  const runtimes: Runtime[] = [];
  afterEach(async () => {
    for (const rt of runtimes.splice(0)) await closeRuntime(rt);
  });

  /** A request an earlier version kept waiting, read back after the update as the device stored it. */
  async function updatedWith(
    request: ProgrammeRequest,
    options: { status?: number | (() => number); programme?: string } = {},
  ) {
    const { status = 201, programme = OTHER_PROGRAMME } = options;
    const resolveStatus = typeof status === "function" ? status : () => status;
    const env = createTestEnvironment();
    const posted: string[] = [];
    const deps = () => ({
      ...env.deps({ now: () => T0 }),
      postJson: async (_url: string, json: string) => (posted.push(json), resolveStatus()),
    });
    const before = await openRuntime(deps(), publishedCalendar(), () => undefined);
    await writeProfile(before, { programme }, "edit");
    await setDevice(before, "programmeRequest", request);
    await closeRuntime(before);
    const rt = await openRuntime(deps(), publishedCalendar(), () => undefined);
    runtimes.push(rt);
    expect(rt.device.programmeRequest).toEqual(request);
    return {
      rt,
      posted,
      reopen: async () => {
        const index = runtimes.indexOf(rt);
        if (index !== -1) runtimes.splice(index, 1);
        await closeRuntime(rt);
        const next = await openRuntime(deps(), publishedCalendar(), () => undefined);
        runtimes.push(next);
        return next;
      },
    };
  }

  it("never sends a typed name an earlier version kept waiting, and deletes it so nothing says it goes out", async () => {
    const { rt, posted } = await updatedWith({ programme: "Ozeanographie", sentAt: null });
    await sendProgrammeRequest(rt);
    expect(posted).toEqual([]);
    expect(rt.device.programmeRequest).toBeNull();
  });

  it("sends a waiting programme of the list", async () => {
    const { rt, posted } = await updatedWith({ programme: "M.A. Cultures of the Global South", sentAt: null });
    await sendProgrammeRequest(rt);
    expect(posted.map((json) => JSON.parse(json).studiengang)).toEqual(["M.A. Cultures of the Global South"]);
    expect(rt.device.programmeRequest).toEqual({ programme: "M.A. Cultures of the Global South", sentAt: T0 });
  });

  it("preserves the chosen name on terminal 4xx refusals without marking sent or retrying on later refreshes", async () => {
    for (const status of [400, 404, 422]) {
      const { rt, posted, reopen } = await updatedWith(
        { programme: "M.A. Cultures of the Global South", sentAt: null },
        { status },
      );
      await sendProgrammeRequest(rt);
      expect(posted).toHaveLength(1);
      expect(rt.device.programmeRequest).toEqual({
        programme: "M.A. Cultures of the Global South",
        sentAt: null,
        refused: true,
      });
      // Subsequent refresh in the same session and after restart must not retry.
      await sendProgrammeRequest(rt);
      expect(posted).toHaveLength(1);
      const restored = await reopen();
      expect(restored.device.programmeRequest).toEqual({
        programme: "M.A. Cultures of the Global South",
        sentAt: null,
        refused: true,
      });
      await sendProgrammeRequest(restored);
      expect(posted).toHaveLength(1);
      const snap = createSnapshotBuilder(restored.deps.clock, restored.catalog, restored.published).snapshot(restored);
      expect(snap.settings.programmeRequest).toEqual({
        programme: "M.A. Cultures of the Global South",
        sent: false,
        refused: true,
      });
    }
  });

  it("keeps retrying on 408 and 5xx responses", async () => {
    for (const status of [408, 500, 503]) {
      const { rt, posted } = await updatedWith(
        { programme: "M.A. Cultures of the Global South", sentAt: null },
        { status },
      );
      await sendProgrammeRequest(rt);
      expect(posted).toHaveLength(1);
      expect(rt.device.programmeRequest).toEqual({ programme: "M.A. Cultures of the Global South", sentAt: null });
      await sendProgrammeRequest(rt);
      expect(posted).toHaveLength(2);
    }
  });

  it("clears a prior refused marker when the student re-selects via askForProgramme", async () => {
    let status = 400;
    const { rt, posted } = await updatedWith(
      { programme: "M.A. Cultures of the Global South", sentAt: null },
      { status: () => status },
    );
    await sendProgrammeRequest(rt);
    expect(rt.device.programmeRequest).toEqual({
      programme: "M.A. Cultures of the Global South",
      sentAt: null,
      refused: true,
    });
    // Retryable failure after re-selecting clears refused so later refreshes retry.
    status = 503;
    await askForProgramme(rt, "M.A. Cultures of the Global South");
    expect(posted).toHaveLength(2);
    expect(rt.device.programmeRequest).toEqual({ programme: "M.A. Cultures of the Global South", sentAt: null });
    // Now a 201 succeeds on the next refresh.
    status = 201;
    await sendProgrammeRequest(rt);
    expect(posted).toHaveLength(3);
    expect(rt.device.programmeRequest).toEqual({ programme: "M.A. Cultures of the Global South", sentAt: T0 });
  });

  it("skips sending when the student switched to a bundled programme while offline", async () => {
    const { rt, posted } = await updatedWith(
      { programme: "M.A. Cultures of the Global South", sentAt: null },
      { programme: "ecoba-po2023" },
    );
    await sendProgrammeRequest(rt);
    expect(posted).toEqual([]);
    expect(rt.device.programmeRequest).toEqual({ programme: "M.A. Cultures of the Global South", sentAt: null });
  });

  it("skips sending without wiping the displayed programme name when the requested programme is now bundled", async () => {
    const { rt, posted } = await updatedWith({
      programme: "B.Sc. Economics and Business Administration",
      sentAt: null,
    });
    await sendProgrammeRequest(rt);
    expect(posted).toEqual([]);
    expect(rt.device.programmeRequest).toEqual({
      programme: "B.Sc. Economics and Business Administration",
      sentAt: null,
    });
  });
});
