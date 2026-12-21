import type { WidgetSession } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { boxText } from "./weekBox";

const session = (extra: Partial<WidgetSession> = {}): WidgetSession => ({
  date: "2026-11-16",
  startMinute: 600,
  endMinute: 690,
  moduleCode: "QDS-EC1a",
  moduleName: "Mikroökonometrie",
  kind: "lecture",
  colour: 1,
  online: false,
  cancelReason: null,
  exception: false,
  placeholder: false,
  ...extra,
});
const texts = (s: WidgetSession) => boxText(s, 8, 1, 40).map((line) => line.text);

describe("a widget box too narrow for its code", () => {
  it("shrinks the whole code where the catalog gives no short form", () => {
    expect(texts(session())).toEqual(["QDS-EC1a"]);
  });

  it("says the catalog's short form where it gives one", () => {
    expect(texts(session({ shortCode: "EC1a" }))).toEqual(["EC1a"]);
  });
});
