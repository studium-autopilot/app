import type { CardStatus, IsoDate, Note } from "@studium-autopilot/core";
import { Alert, StyleSheet, View } from "react-native";
import type { NoteCard } from "../../state/learning";
import { useActions } from "../../state/store";
import { Button, Card, instant, joinParts, RATING_LABEL, shortDate, SPACE, Txt } from "../../ui";
import { useNow } from "../model/useNow";
import { gapName } from "./gapText";

const STATUS: Readonly<Record<CardStatus, string>> = {
  new: "neu",
  learning: "wird gerade gelernt",
  due: "heute fällig",
  scheduled: "geplant",
  suspended: "ausgesetzt",
  buried: "bis morgen zurückgestellt",
  paused: "Stapel pausiert",
};

/** Where the card stands: "gelernt" (only Abfragen brings it), "wieder Mo 7.12.", or its status. */
function progressWord(card: NoteCard, today: IsoDate): string {
  if (card.learnt && card.status === "scheduled") return "gelernt, kommt beim Abfragen";
  return card.status === "scheduled" && card.due ? `wieder ${shortDate(card.due, today)}` : STATUS[card.status];
}

/** Ratings shown per card, newest first. */
const RECENT = 6;

function side(card: NoteCard, note: Pick<Note, "kind" | "front">): string {
  if (note.kind === "cloze") return gapName(note.front, card.ord);
  return card.ord === 1 ? "Rückseite → Vorderseite" : "Vorderseite → Rückseite";
}

/**
 * Lernstand in the card sheet, as the plugin's history window showed it: per card its status, next date, how often it was
 * forgotten, the leech mark and its last ratings; Aussetzen or Fortsetzen (which also clears the leech mark) and Zurücksetzen.
 */
export function CardProgress({ cards, note }: { cards: readonly NoteCard[]; note: Pick<Note, "kind" | "front"> }) {
  const actions = useActions();
  const { today } = useNow();
  if (!cards.length) return null;
  const reset = (card: NoteCard) =>
    Alert.alert(
      "Lernstand zurücksetzen?",
      "Die Karte kommt wieder als neue Karte. Ihre Bewertungen bleiben in der Statistik.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Zurücksetzen",
          style: "destructive",
          onPress: () => void actions.learning.setCard(card.cardId, "reset"),
        },
      ],
    );
  return (
    <Card label="Lernstand">
      {cards.map((card) => (
        <View key={card.cardId} style={styles.card}>
          <Txt variant="rowTitle">
            {[cards.length > 1 ? side(card, note) : null, progressWord(card, today)].filter(Boolean).join(": ")}
          </Txt>
          {card.lapses || card.leech ? (
            <Txt variant="meta" tone={card.leech ? "bad" : "muted"}>
              {joinParts(card.lapses ? `${card.lapses}× vergessen` : null, card.leech ? "schwierig" : null)}
            </Txt>
          ) : null}
          {[...card.reviews]
            .reverse()
            .slice(0, RECENT)
            .map((review) => (
              <Txt key={review.eventId} variant="small" tone="muted" tabular>
                {joinParts(instant(review.t, today), RATING_LABEL[review.rating - 1])}
              </Txt>
            ))}
          <View style={styles.buttons}>
            {card.status === "suspended" || card.leech ? (
              <Button
                label={card.status === "suspended" ? "Fortsetzen" : "Markierung entfernen"}
                small
                variant="quiet"
                onPress={() => void actions.learning.setCard(card.cardId, "unsuspend")}
              />
            ) : (
              <Button
                label="Aussetzen"
                small
                variant="quiet"
                onPress={() => void actions.learning.setCard(card.cardId, "suspend")}
              />
            )}
            {card.reviews.length ? (
              <Button label="Zurücksetzen" small variant="quiet" destructive onPress={() => reset(card)} />
            ) : null}
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 2, paddingVertical: SPACE.xs },
  // Wraps: at large text sizes "Markierung entfernen" and "Zurücksetzen" don't fit side by side.
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, marginTop: SPACE.xs },
});
