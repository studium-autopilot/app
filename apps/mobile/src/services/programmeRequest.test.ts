import { afterEach, describe, expect, it } from "vitest";
import { OTHER_PROGRAMME, publishedCalendar } from "@studium-autopilot/core";
import type { ProgrammeRequest } from "../data/deviceRepo";
import { openRuntime } from "./openRuntime";
import { requestableProgramme, sendProgrammeRequest } from "./programmeRequest";
import { setDevice, type Runtime } from "./runtime";
import { writeProfile } from "./studyActions";
import { closeRuntime } from "./sync/testing/hookedRuntime";
import { createTestEnvironment } from "./testing/nodeDeps";

const T0 = Date.UTC(2026, 11, 12, 10, 0);

describe("requestableProgramme", () => {
  it("sends only a programme of the university's list that the app doesn't have", () => {
    expect(requestableProgramme("M.Sc. Schulpsychologie")).toBe("M.Sc. Schulpsychologie");
    // The app has it: picking it leads to its setup, never to a request.
    expect(requestableProgramme("B.Sc. Economics and Business Administration")).toBeNull();
  });

  it("refuses a typed name, as the first versions sent them (11.12.: a request named a programme Tübingen doesn't have)", () => {
    expect(requestableProgramme("Biotechnologie")).toBeNull();
    expect(requestableProgramme("m.sc. schulpsychologie")).toBeNull();
    expect(requestableProgramme("")).toBeNull();
  });
});

describe("sendProgrammeRequest", () => {
  const runtimes: Runtime[] = [];
  afterEach(async () => {
    for (const rt of runtimes.splice(0)) await closeRuntime(rt);
  });

  /** A request an earlier version kept waiting, read back after the update as the device stored it. */
  async function updatedWith(request: ProgrammeRequest, options: { status?: number; programme?: string } = {}) {
    const { status = 201, programme = OTHER_PROGRAMME } = options;
    const env = createTestEnvironment();
    const posted: string[] = [];
    const deps = () => ({
      ...env.deps({ now: () => T0 }),
      postJson: async (_url: string, json: string) => (posted.push(json), status),
    });
    const before = await openRuntime(deps(), publishedCalendar(), () => undefined);
    await writeProfile(before, { programme }, "edit");
    await setDevice(before, "programmeRequest", request);
    await closeRuntime(before);
    const rt = await openRuntime(deps(), publishedCalendar(), () => undefined);
    runtimes.push(rt);
    expect(rt.device.programmeRequest).toEqual(request);
    return { rt, posted };
  }

  it("never sends a typed name an earlier version kept waiting, and deletes it so nothing says it goes out", async () => {
    const { rt, posted } = await updatedWith({ programme: "Ozeanographie", sentAt: null });
    await sendProgrammeRequest(rt);
    expect(posted).toEqual([]);
    expect(rt.device.programmeRequest).toBeNull();
  });

  it("sends a waiting programme of the list", async () => {
    const { rt, posted } = await updatedWith({ programme: "M.Sc. Schulpsychologie", sentAt: null });
    await sendProgrammeRequest(rt);
    expect(posted.map((json) => JSON.parse(json).studiengang)).toEqual(["M.Sc. Schulpsychologie"]);
    expect(rt.device.programmeRequest).toEqual({ programme: "M.Sc. Schulpsychologie", sentAt: T0 });
  });

  it("drops a non-retryable 4xx refusal without marking it sent, and keeps retrying 408", async () => {
    for (const status of [400, 404, 422]) {
      const { rt, posted } = await updatedWith({ programme: "M.Sc. Schulpsychologie", sentAt: null }, { status });
      await sendProgrammeRequest(rt);
      expect(posted).toHaveLength(1);
      expect(rt.device.programmeRequest).toBeNull();
    }
    const timeout = await updatedWith({ programme: "M.Sc. Schulpsychologie", sentAt: null }, { status: 408 });
    await sendProgrammeRequest(timeout.rt);
    expect(timeout.posted).toHaveLength(1);
    expect(timeout.rt.device.programmeRequest).toEqual({ programme: "M.Sc. Schulpsychologie", sentAt: null });
  });

  it("skips sending when the student switched to a bundled programme while offline", async () => {
    const { rt, posted } = await updatedWith(
      { programme: "M.Sc. Schulpsychologie", sentAt: null },
      { programme: "ecoba-po2023" },
    );
    await sendProgrammeRequest(rt);
    expect(posted).toEqual([]);
    expect(rt.device.programmeRequest).toEqual({ programme: "M.Sc. Schulpsychologie", sentAt: null });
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
