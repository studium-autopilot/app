import { expect, it } from "vitest";
import { systemFace } from "./fonts";

it("asks Android for its own face by a name it knows", () => {
  expect(systemFace("android")).toBe("sans-serif");
  expect(systemFace("ios")).toBe("System");
});
