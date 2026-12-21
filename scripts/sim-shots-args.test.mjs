import { describe, expect, it } from "vitest";
import { WEB_CONNECTOR_STARTS } from "../apps/mobile/src/native/webConnector";
import { checkMore, CONNECTOR_STATES } from "./sim-shots-args.mjs";

describe("sim-shots-args --connector", () => {
  it("accepts supported connector states and rejects typos before the macOS run starts", () => {
    expect(checkMore("--connector text-off")).toEqual({ args: ["--connector", "text-off"] });
    expect(checkMore("--connector text-of").error).toMatch(
      /--connector "text-of": the value is a state of the connector's stand-in/,
    );
  });

  it("matches WEB_CONNECTOR_STARTS in apps/mobile/src/native/webConnector.ts", () => {
    expect([...CONNECTOR_STATES].sort()).toEqual([...WEB_CONNECTOR_STARTS].sort());
  });
});
