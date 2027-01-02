import { router } from "expo-router";
import { Alert } from "react-native";
import { limitKey } from "@studium-autopilot/core";
import type { DeckRow, LearningSnapshot } from "../../state/learning";
import type { AppActions } from "../../state/store";
import { showActionSheet, showPrompt } from "../../ui";
import { count } from "../../ui/text";

export interface MenuOption {
  label: string;
  destructive?: boolean;
  onPress: () => void;
}

/** The action sheet with one handler per option; "Abbrechen" closes it. */
export function chooseFrom(title: string | undefined, options: readonly MenuOption[]) {
  const destructive = options.findIndex((option) => option.destructive);
  showActionSheet(
    {
      ...(title ? { title } : {}),
      options: [...options.map((option) => option.label), "Abbrechen"],
      cancelButtonIndex: options.length,
      ...(destructive >= 0 ? { destructiveButtonIndex: destructive } : {}),
    },
    (index) => options[index]?.onPress(),
  );
}

export const newCard = (deckId: string) => router.push({ pathname: "/karte", params: { deck: deckId } });
export const importCards = (deckId: string) => router.push({ pathname: "/import", params: { deck: deckId } });
export const learn = (deckId?: string) =>
  router.push({ pathname: "/lernsitzung", params: deckId ? { deck: deckId } : {} });

/** A check ("Abfragen") of every learnt card, a module's (its limit key) or one deck's. */
export const checkCards = (scope: { module: string } | { deck: string } | null = null) =>
  router.push({ pathname: "/lernsitzung", params: { check: "1", ...(scope ?? {}) } });

/**
 * Abfragen from Karteikarten: everything learnt, or one module (a deck without module stands for itself), each with the cards a
 * check can still ask today; straight to the check when only one module has any.
 */
export function openCheckMenu(learning: LearningSnapshot) {
  const groups = new Map<string, string>();
  for (const row of learning.decks)
    if (row.learntCount && !row.deck.paused) groups.set(limitKey(row.deck), row.deck.moduleCode ?? row.deck.title);
  const open = [...groups]
    .map(([key, label]) => ({ key, label, open: learning.check({ limitKey: key }).open }))
    .filter((g) => g.open);
  if (open.length < 2) return checkCards(open[0] ? { module: open[0].key } : null);
  chooseFrom("Abfragen: vergessene Karten gehen zurück zu Lernen", [
    { label: `Alle gelernten Karten (${learning.check(null).open})`, onPress: () => checkCards() },
    ...open.map((g) => ({ label: `${g.label} (${g.open})`, onPress: () => checkCards({ module: g.key }) })),
  ]);
}

/** Üben goes through cards without changing their schedule: all of the deck, the ones ever forgotten, leeches or one chapter. */
export function openPracticeMenu(deckId: string, chapters: readonly string[], leeches: number) {
  const go = (params: { only?: string; chapter?: string }) =>
    router.push({ pathname: "/lernsitzung", params: { deck: deckId, practice: "1", ...params } });
  chooseFrom("Üben, ohne den Lernplan der Karten zu ändern", [
    { label: "Alle Karten", onPress: () => go({}) },
    { label: "Schon einmal vergessen", onPress: () => go({ only: "failed" }) },
    ...(leeches ? [{ label: `Schwierige Karten (${leeches})`, onPress: () => go({ only: "leech" }) }] : []),
    ...(chapters.length > 1 ? chapters.map((chapter) => ({ label: chapter, onPress: () => go({ chapter }) })) : []),
  ]);
}

/** Everything one does to a deck now and then: new card, import, pass on, rename, module, pause, delete. */
export function openDeckMenu(
  row: DeckRow,
  modules: readonly string[],
  actions: AppActions,
  on: { share: () => void; deleted?: () => void },
) {
  const { deck } = row;
  const choices = [...new Set([...(deck.moduleCode ? [deck.moduleCode] : []), ...modules])];
  chooseFrom(deck.title, [
    { label: "Neue Karte", onPress: () => newCard(deck.id) },
    { label: "Importieren", onPress: () => importCards(deck.id) },
    ...(row.cardCount ? [{ label: "Weitergeben", onPress: on.share }] : []),
    {
      label: "Umbenennen",
      onPress: () =>
        showPrompt(
          "Stapel umbenennen",
          undefined,
          [
            { text: "Abbrechen", style: "cancel" },
            {
              text: "Sichern",
              onPress: (title?: string) => void (title?.trim() && actions.learning.updateDeck(deck.id, { title })),
            },
          ],
          "plain-text",
          deck.title,
        ),
    },
    {
      label: "Modul",
      onPress: () =>
        chooseFrom("Modul", [
          { label: "ohne Modul", onPress: () => void actions.learning.updateDeck(deck.id, { moduleCode: null }) },
          ...choices.map((code) => ({
            label: code,
            onPress: () => void actions.learning.updateDeck(deck.id, { moduleCode: code }),
          })),
        ]),
    },
    {
      label: deck.paused ? "Fortsetzen" : "Pausieren",
      onPress: () => void actions.learning.updateDeck(deck.id, { paused: !deck.paused }),
    },
    {
      label: "Löschen",
      destructive: true,
      onPress: () =>
        Alert.alert(
          `„${deck.title}“ löschen?`,
          `${count(row.cardCount, "Karte geht", "Karten gehen")} mit. Ihr Lernstand bleibt und kommt zurück, wenn du den Stapel wieder importierst.`,
          [
            { text: "Abbrechen", style: "cancel" },
            {
              text: "Löschen",
              style: "destructive",
              onPress: () => void actions.learning.deleteDeck(deck.id).then(on.deleted),
            },
          ],
        ),
    },
  ]);
}
