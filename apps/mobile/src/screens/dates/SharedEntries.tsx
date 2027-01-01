import type { StudyEvent } from "@studium-autopilot/core";
import { Linking, StyleSheet, View } from "react-native";
import { Button, RowGroup, SPACE, SwitchRow, Txt, useLayout } from "../../ui";
import { deviceWord } from "../settings/deviceWord";
import { tickDetail } from "./eventTick";
import { useEventActions } from "./useEventActions";

/**
 * The subjects of an exam registration they share (`StudyEvent.sharedBy`), each with its own text, source, tick and hiding: one
 * may close an early exam sooner ("am Tag davor"), and a student registers for each on its own, so a tick for one must leave
 * the other's reminders ringing.
 */
export function SharedEntries({ entries }: { entries: NonNullable<StudyEvent["sharedBy"]> }) {
  return entries.map(({ subject, event }) => <SharedEntry key={event.id} subject={subject} event={event} />);
}

function SharedEntry({ subject, event }: { subject: string; event: StudyEvent }) {
  const { pad } = useLayout();
  const { tick, setDone, hide, link, source, note } = useEventActions(event, subject);
  return (
    <RowGroup>
      <View style={[styles.text, { padding: pad }]}>
        <Txt variant="rowTitle">{subject}</Txt>
        {event.info ? <Txt selectable>{event.info}</Txt> : null}
        {note ? <Txt selectable>{`Notiz: ${note}`}</Txt> : null}
        <Txt variant="meta" tone="muted">
          {source}
        </Txt>
      </View>
      <SwitchRow
        title="Erledigt"
        of={subject}
        detail={tickDetail(tick, deviceWord())}
        value={tick.done}
        onChange={(done) => void setDone(done)}
      />
      <View style={[styles.actions, { paddingHorizontal: pad }]}>
        <Button
          small
          label="Ausblenden"
          icon="eye.slash"
          variant="quiet"
          flush="leading"
          accessibilityLabel={`Ausblenden, ${subject}`}
          onPress={hide}
        />
        {link ? (
          <Button
            small
            label="Quelle öffnen"
            icon="safari"
            variant="quiet"
            accessibilityLabel={`Quelle öffnen, ${subject}`}
            onPress={() => void Linking.openURL(link)}
          />
        ) : null}
      </View>
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  text: { gap: SPACE.s },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, paddingVertical: SPACE.xs },
});
