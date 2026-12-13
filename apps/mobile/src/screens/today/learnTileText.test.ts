import { describe, expect, it } from "vitest";
import { learningTile } from "../learning/todayModel";
import { learnTileText } from "./learnTileText";

describe("learnTileText", () => {
  it("sets a time as a value, each number joined to its unit", () => {
    expect(learnTileText("2 Std. 35 Min.")).toEqual({ value: "2 Std. 35 Min." });
    expect(learnTileText("25 Min.")).toEqual({ value: "25 Min." });
  });

  it("sets the Lernplan's card count as a value", () => {
    const cards = learningTile({ today: [], spent: 0 }, 3).value;
    expect(learnTileText(cards)).toEqual({ value: "3 Karten" });
  });

  it("sets words as a title", () => {
    expect(learnTileText("geschafft")).toEqual({ title: "geschafft" });
    expect(learnTileText("nichts eingeplant")).toEqual({ title: "nichts eingeplant" });
  });
});
