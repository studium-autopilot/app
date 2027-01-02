import type { Deck, Note } from "@studium-autopilot/core";
import { expect, it, vi } from "vitest";
import type { DeckRow } from "../../state/learning";

const copyText = vi.hoisted(() => vi.fn<(text: string) => Promise<boolean>>());
const menu = vi.hoisted(() => ({ options: [] as readonly { label: string; onPress: () => void }[] }));
vi.mock("../../platform/copyText", () => ({ copyText }));
vi.mock("../../platform/shareTextFile", () => ({ shareTextFile: vi.fn() }));
vi.mock("./deckMenus", () => ({
  chooseFrom: (_title: string, options: typeof menu.options) => void (menu.options = options),
}));

import { openShareMenu } from "./shareDeck";

it("says whether the cards for Quizlet were copied, also when they weren't", async () => {
  const note = { id: "k000001", kind: "basic", front: "Soll", back: "links", chapter: null } as Note;
  const said: string[] = [];
  const row = { deck: { title: "Buchführung" } as Deck } as DeckRow;
  openShareMenu(row, [note], ({ text }) => said.push(text));
  const copy = () => menu.options.find((option) => option.label === "Für Quizlet kopieren")!.onPress();
  copyText.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  copy();
  await vi.waitFor(() => expect(said).toHaveLength(1));
  copy();
  await vi.waitFor(() => expect(said).toHaveLength(2));
  expect(copyText).toHaveBeenCalledWith("Soll\tlinks");
  expect(said[0]).toContain("Kopiert.");
  expect(said[1]).toBe("Die Karten ließen sich nicht kopieren. Versuch es noch einmal.");
});
