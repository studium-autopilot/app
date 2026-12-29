import { describe, expect, it } from "vitest";
import { heldTrack, obsidianFor } from "./heldTrack";

const OLD = "ba-erziehungswissenschaft-po2018";
const NEW = "ba-soziale-arbeit-und-weiterbildung-po2026";

describe("the first start's Variante", () => {
  it("is the one picked for the PO the store holds, and none while another PO is held", () => {
    const picked = { id: "adultEducation", of: OLD };
    expect(heldTrack(OLD, picked, null)).toBe("adultEducation");
    // A start tap moved the PO: the same id under PO 2026 is no answer the student gave there.
    expect(heldTrack(NEW, picked, null)).toBeNull();
    // The next tap moved it back, or the move lost to another device's answer: the PO it was picked for holds it again.
    expect(heldTrack(OLD, picked, null)).toBe("adultEducation");
  });

  it("picked for the new PO before the snapshot shows it, holds once it does, whenever the move's write comes back", () => {
    const picked = { id: "socialWork", of: NEW };
    expect(heldTrack(OLD, picked, null)).toBeNull();
    expect(heldTrack(NEW, picked, null)).toBe("socialWork");
  });

  it("from Obsidian holds for the link's programme, behind the student's own pick", () => {
    const answers = { programme: OLD, track: "adultEducation" };
    expect(heldTrack(OLD, null, answers)).toBe("adultEducation");
    expect(heldTrack(NEW, null, answers)).toBeNull();
    expect(heldTrack(OLD, { id: "socialWork", of: OLD }, answers)).toBe("socialWork");
    // A pick for another PO leaves the link's answer for its own.
    expect(heldTrack(OLD, { id: "socialWork", of: NEW }, answers)).toBe("adultEducation");
  });

  it("from Obsidian counts as answered only while the link's programme is held, so the Variante step asks again under another", () => {
    const answers = { programme: OLD, studyStart: "WS 2025/26", track: "adultEducation" };
    expect(obsidianFor(OLD, answers)).toBe(answers);
    expect(obsidianFor(NEW, answers)).toEqual({ programme: OLD, studyStart: "WS 2025/26", track: undefined });
    expect(obsidianFor(NEW, { programme: OLD })).toEqual({ programme: OLD });
    expect(obsidianFor(NEW, null)).toBeNull();
  });

  it("invalidates a picked track when Part 2 or Part 2's PO changes in a composed catalog id", () => {
    const comboOld = "krpo2021:hf-politikwissenschaft-po2019+nf-allgemeine-rhetorik-po2019";
    const comboNewPo = "krpo2021:hf-politikwissenschaft-po2019+nf-allgemeine-rhetorik-po2023";
    const comboOtherPart = "krpo2021:hf-politikwissenschaft-po2019+nf-philosophie-po2021";
    const picked = { id: "civil", of: comboOld };
    expect(heldTrack(comboOld, picked, null)).toBe("civil");
    expect(heldTrack(comboNewPo, picked, null)).toBeNull();
    expect(heldTrack(comboOtherPart, picked, null)).toBeNull();
  });
});
