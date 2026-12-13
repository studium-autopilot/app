import { describe, expect, it } from "vitest";
import { mix, over } from "./colour";

describe("over", () => {
  it("lays a see-through colour over its base as the opaque colour it gives there", () => {
    expect(over("rgba(255, 0, 0, 1)", "#ffffff")).toBe("#ff0000");
    expect(over("rgba(255, 0, 0, 0)", "#123456")).toBe("#123456");
    expect(over("rgba(44, 52, 64, 0.12)", "#fbf8f1")).toBe(mix("#2c3440", "#fbf8f1", 0.12));
  });
});
