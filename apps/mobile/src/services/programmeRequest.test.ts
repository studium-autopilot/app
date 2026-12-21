import { afterEach, describe, expect, it } from "vitest";
import { publishedCalendar } from "@studium-autopilot/core";
import type { ProgrammeRequest } from "../data/deviceRepo";
import { openRuntime } from "./openRuntime";
import { requestableProgramme, sendProgrammeRequest } from "./programmeRequest";
import { setDevice, type Runtime } from "./runtime";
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
  async function updatedWith(request: ProgrammeRequest) {
    const env = createTestEnvironment();
    const posted: string[] = [];
    const deps = () => ({
      ...env.deps({ now: () => T0 }),
      postJson: async (_url: string, json: string) => (posted.push(json), 201),
    });
    const before = await openRuntime(deps(), publishedCalendar(), () => undefined);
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
});
