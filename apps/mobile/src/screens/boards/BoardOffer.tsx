import type { Board } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { Button, Card, SPACE, Txt, type PageColours } from "../../ui";
import type { BoardSender } from "../../data/boardRepo";
import { assistantOf, mayText } from "./boardText";

/** Atop a proposed page: who made it, what they may do with it once it is there, and the choice. */
export function BoardOffer({
  board,
  from,
  page,
  onAccept,
  onDecline,
}: {
  board: Board;
  from: BoardSender;
  page: PageColours;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <Card>
      <Txt variant="rowTitle">{`${assistantOf(from)} möchte dir diese Seite anlegen`}</Txt>
      <Txt variant="meta" tone="muted">
        {mayText(board, from)}
      </Txt>
      <View style={styles.buttons}>
        <Button label="Hinzufügen" variant="main" page={page} onPress={onAccept} />
        <Button label="Ablehnen" variant="quiet" onPress={onDecline} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.s, paddingTop: SPACE.xs },
});
