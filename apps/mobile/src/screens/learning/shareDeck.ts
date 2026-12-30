/** "Weitergeben" in the deck's menu: its cards for a fellow student with this app, for Anki or for Quizlet, without the Lernstand. */
import { ankiFile, deckFile, quizletText, type Note } from "@studium-autopilot/core";
import { safeFileName } from "@studium-autopilot/uni";
import type { DeckRow } from "../../state/learning";
import { copyText } from "../../platform/copyText";
import { shareTextFile } from "../../platform/shareTextFile";
import { chooseFrom } from "./deckMenus";

export function openShareMenu({ deck }: DeckRow, notes: readonly Note[], toast: (toast: { text: string }) => void) {
  const share = async (name: string, text: string) => {
    const shared = await shareTextFile(safeFileName(name, "txt", "Karteikarten"), text).catch(() => false);
    if (!shared) toast({ text: "Die Datei ließ sich nicht weitergeben. Versuch es noch einmal." });
  };
  chooseFrom("Karten weitergeben, ohne deinen Lernstand", [
    { label: "Datei für diese App", onPress: () => void share(deck.title, deckFile(notes)) },
    { label: "Datei für Anki", onPress: () => void share(`${deck.title} (Anki)`, ankiFile(deck.title, notes)) },
    {
      label: "Für Quizlet kopieren",
      onPress: () =>
        void copyText(quizletText(notes)).then((copied) =>
          toast({
            text: copied
              ? "Kopiert. Füg die Karten in Quizlet unter „Importieren“ ein."
              : "Die Karten ließen sich nicht kopieren. Versuch es noch einmal.",
          }),
        ),
    },
  ]);
}
