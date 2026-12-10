import { webPlatform, type WebGlobals } from "@studium-autopilot/connector";
import { solveWork } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { joinClientData, spaceClientData } from "../../creation";
import { openGate } from "./openGate";

const platform = webPlatform(globalThis as unknown as WebGlobals);
const terms = { bits: 7, parts: 3 };

describe("gate open", () => {
  it("lets in a space of class open for the work over the request's client data, names its terms, and nothing for another step's", async () => {
    const gate = openGate({ platform, terms });
    expect([gate.kind, gate.terms]).toEqual(["open", { work: terms }]);
    const clientData = await spaceClientData(platform, "space.open.1.mac", "token");
    const work = await solveWork(platform, clientData, terms, async () => undefined);
    expect(await gate.verify({ clientData, proof: { kind: "open", work } })).toEqual({ ok: true, class: "open" });
    // The same challenge and token for a join: another label, so the work doesn't carry over.
    const joining = await joinClientData(platform, "space.open.1.mac", "token");
    expect(await gate.verify({ clientData: joining, proof: { kind: "open", work } })).toEqual({ ok: false, reason: "short" });
    expect(await gate.verify({ clientData, proof: { kind: "open" } })).toEqual({ ok: false, reason: "unreadable" });
  });
});
