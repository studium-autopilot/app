import { describe, expect, it } from "vitest";
import { heldTrack } from "./heldTrack";

const OLD = "ba-erziehungswissenschaft-po2018";
const NEW = "ba-soziale-arbeit-und-weiterbildung-po2026";

describe("the first start's Variante", () => {
  it("is the one picked for the PO the store holds, and none while another PO is held", () => {
    const picked = { id: "adultEducation", of: OLD };
    expect(heldTrack(OLD, picked)).toBe("adultEducation");
    // A start tap moved the PO: the same id under PO 2026 is no answer the student gave there.
    expect(heldTrack(NEW, picked)).toBeNull();
    // The next tap moved it back, or the move lost to another device's answer: the PO it was picked for holds it again.
    expect(heldTrack(OLD, picked)).toBe("adultEducation");
  });

  it("picked for the new PO before the snapshot shows it, holds once it does, whenever the move's write comes back", () => {
    const picked = { id: "socialWork", of: NEW };
    expect(heldTrack(OLD, picked)).toBeNull();
    expect(heldTrack(NEW, picked)).toBe("socialWork");
  });

  it("invalidates a picked track when Part 2 or Part 2's PO changes in a composed catalog id", () => {
    const comboOld = "krpo2021:hf-politikwissenschaft-po2019+nf-allgemeine-rhetorik-po2019";
    const comboNewPo = "krpo2021:hf-politikwissenschaft-po2019+nf-allgemeine-rhetorik-po2023";
    const comboOtherPart = "krpo2021:hf-politikwissenschaft-po2019+nf-philosophie-po2021";
    const picked = { id: "civil", of: comboOld };
    expect(heldTrack(comboOld, picked)).toBe("civil");
    expect(heldTrack(comboNewPo, picked)).toBeNull();
    expect(heldTrack(comboOtherPart, picked)).toBeNull();
  });
});
