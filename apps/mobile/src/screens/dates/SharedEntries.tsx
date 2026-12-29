import type { StudyEvent } from "@studium-autopilot/core";
import { Linking, StyleSheet, View } from "react-native";
import { Button, Card, Txt } from "../../ui";
import { sourceLink } from "./useEventActions";

/**
 * What each subject says about an exam registration they share (`StudyEvent.sharedBy`): its own text and its own page, since one
 * may close an early exam sooner ("am Tag davor") or have its own news.
 */
export function SharedEntries({ entries }: { entries: NonNullable<StudyEvent["sharedBy"]> }) {
  return entries.map(({ subject, event }) => {
    const link = sourceLink(event);
    return (
      <Card key={event.id}>
        <Txt variant="rowTitle">{subject}</Txt>
        {event.info ? <Txt selectable>{event.info}</Txt> : null}
        {link ? (
          <View style={styles.link}>
            <Button
              small
              label="Quelle öffnen"
              icon="safari"
              variant="quiet"
              flush="leading"
              accessibilityLabel={`Quelle öffnen, ${subject}`}
              onPress={() => void Linking.openURL(link)}
            />
          </View>
        ) : null}
      </Card>
    );
  });
}

const styles = StyleSheet.create({ link: { flexDirection: "row" } });
