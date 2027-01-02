import { expect, it } from "vitest";
import { contrast, EVENT_KIND_COLOURS, RIVER } from "../../ui/tokens";
import { LOOKS } from "../../ui/tokens/palette";
import { readable } from "../today/scene/light";

it("writes the next date's day readably on its full colour, in every look", () => {
  const cloths = [RIVER.deadline, RIVER.exam, ...LOOKS.flatMap((look) => Object.values(EVENT_KIND_COLOURS[look]))];
  for (const cloth of cloths) {
    const { ground, ink } = readable(cloth);
    expect(contrast(ink, ground), cloth).toBeGreaterThanOrEqual(4.5);
  }
});
