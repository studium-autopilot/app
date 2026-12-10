import { describe, expect, it } from "vitest";
import { roomName } from "./roomName";

describe("roomName", () => {
  it.each([
    // The central data's form and Alma's, in one week (review o2).
    ["Hörsaal 24 (Kupferbau)", "Kupferbau, Hörsaal 24"],
    ["Kupferbau, Hörsaal 21", "Kupferbau, Hörsaal 21"],
    ["Hörsaal 21, Kupferbau", "Kupferbau, Hörsaal 21"],
    ["Hörsaal 1 (Beispielhaus 2)", "Beispielhaus 2, Hörsaal 1"],
    ["Seminarraum 0.02 (Beispielbau)", "Beispielbau, Seminarraum 0.02"],
    ["Kupferbau HS 25", "Kupferbau, Hörsaal 25"],
    ["Hörsaal 24 Kupferbau", "Kupferbau, Hörsaal 24"],
    ["Kupferbau - Hörsaal 21", "Kupferbau, Hörsaal 21"],
    ["Neue Aula – HS 9", "Neue Aula, Hörsaal 9"],
    ["Audimax (Neue Aula)", "Neue Aula, Audimax"],
    ["HS 9", "Hörsaal 9"],
    ["HS 9 (+ Zoom)", "Hörsaal 9 (+ Zoom)"],
    ["  Brechtbau,   Raum 037 ", "Brechtbau, Raum 037"],
  ])("%s → %s", (raw, named) => {
    expect(roomName(raw)).toBe(named);
  });

  it.each([
    "Neue Aula, Audimax",
    "online per Zoom",
    "Raum folgt",
    "Hörsaal 9",
    "Hörsaal 1, Hörsaal 2",
    "Hörsaalzentrum (Beispielbau)",
    "Beispielstraße 5",
    // What says how or where inside is no building (review of o3).
    "Hörsaal 21 und online",
    "Hörsaal 1 (hybrid)",
    "Raum 3 (2. OG)",
    "Hörsaal 1 - online",
    "Seminarraum 1 (barrierefrei)",
    "Großer Saal 3",
    "Hörsaal 1 (Online)",
  ])(
    "leaves %s as written",
    (room) => {
      expect(roomName(room)).toBe(room);
    },
  );
});
