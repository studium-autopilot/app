import { expect, it } from "vitest";
import { capsule } from "./capsule";

it("shows nothing over an open sheet for a refresh the Windows app started on its own", () => {
  const over = (running: boolean, silent: boolean) =>
    capsule({ desktop: true, place: "sheet", note: false, refresh: { running, silent } });
  expect([over(true, false), over(true, true), over(false, false)]).toEqual(["button", null, null]);
});
