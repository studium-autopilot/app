import { expect, it } from "vitest";
import { bandColour, withField, withScroll } from "./band";

const FIELD = { colour: "blue", height: 500 };

it("has the field's colour until its end has gone under the band, and again on the way back", () => {
  const band = withField(null, FIELD);
  expect(bandColour(band)).toBe("blue");
  expect(bandColour(withScroll(band, 470))).toBe("blue");
  const under = withScroll(band, 480);
  expect(bandColour(under)).toBeNull();
  expect(bandColour(withScroll(under, 10))).toBe("blue");
});

it("stays with the page while a scrolled field changes its colour", () => {
  const under = withScroll(withField(null, FIELD), 480);
  expect(bandColour(withField(under, { ...FIELD, colour: "red" }))).toBeNull();
});

it("begins at the top again after another design, however far it was scrolled", () => {
  const under = withScroll(withField(null, FIELD), 480);
  const other = withField(under, null);
  expect(bandColour(withScroll(other, 0))).toBeNull();
  expect(bandColour(withField(other, FIELD))).toBe("blue");
});
