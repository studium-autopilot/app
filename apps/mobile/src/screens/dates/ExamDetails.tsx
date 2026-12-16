import type { StudyEvent } from "@studium-autopilot/core";
import { Linking, StyleSheet, useWindowDimensions, View } from "react-native";
import { Button } from "../../ui/Button";
import { BLOCK } from "../../ui/DenseRow";
import { joinParts, longDay, timeRange } from "../../ui/format";
import { Txt } from "../../ui/Text";
import { grownWidth } from "../../ui/textRoom";
import { SPACE } from "../../ui/theme";
import { UnofficialMark } from "../../ui/UnofficialMark";
import { useLayout } from "../../ui/useLayout";
import { useEventActions } from "./useEventActions";

/**
 * An exam's row opened on Prüfungen, in the row's text column: what the row shortens or leaves out (the day in full, the whole
 * place, the source's description, a note written before), "Note eintragen" once written without a result, "Erledigt", "Gruppe
 * wählen", "Quelle öffnen", "Ausblenden" (an own date: "Bearbeiten", "Löschen"), and where the date comes from. Nothing to switch for Alma: the row says the registration
 * Alma's page "Belegungen" reports, and the checklist over the season holds the switch while Alma can't be read (Philip, 16.12.).
 */
export function ExamDetails({ event, onGrade }: { event: StudyEvent; onGrade?: () => void }) {
  const { pad } = useLayout();
  const { fontScale } = useWindowDimensions();
  const { tick, setDone, hide, edit, remove, link, pickGroup, source, note } = useEventActions(event);
  const own = event.source === "own";
  const when = joinParts(longDay(event.start), timeRange(event.startMinute, event.endMinute), event.place);
  return (
    <View style={[styles.panel, { paddingLeft: pad + grownWidth(BLOCK, fontScale) + SPACE.m, paddingRight: pad, paddingBottom: pad }]}>
      <Txt variant="meta" selectable>
        {when}
      </Txt>
      {event.unofficial ? <UnofficialMark text="Inoffiziell" /> : null}
      {event.info ? (
        <Txt variant="meta" tone="muted" selectable>
          {event.info}
        </Txt>
      ) : null}
      {note ? (
        <Txt variant="meta" selectable>
          {`Notiz: ${note}`}
        </Txt>
      ) : null}
      <View style={styles.actions}>
        {/* Written without a result: the row, closed, leads there too. */}
        {onGrade ? <Button small label="Note eintragen" icon="pencil.line" onPress={onGrade} /> : null}
        {/* Ticked, it leaves Heute, the reminders, the widgets and the month, as on Termine. */}
        <Button
          small
          label={tick.done ? "Erledigt" : "Abhaken"}
          icon={tick.done ? "checkmark.circle.fill" : "checkmark.circle"}
          onPress={() => void setDone(!tick.done)}
          accessibilityLabel={tick.done ? "Erledigt, wieder öffnen" : "Als erledigt abhaken"}
        />
        {pickGroup ? <Button small label="Gruppe wählen" icon="person.2" variant="quiet" onPress={pickGroup} /> : null}
        {link ? <Button small label="Quelle öffnen" icon="safari" variant="quiet" onPress={() => void Linking.openURL(link)} /> : null}
        {own ? (
          <>
            <Button small label="Bearbeiten" icon="pencil" variant="quiet" onPress={edit} />
            <Button small label="Löschen" icon="trash" variant="quiet" destructive onPress={() => remove()} />
          </>
        ) : (
          <Button small label="Ausblenden" icon="eye.slash" variant="quiet" onPress={hide} />
        )}
      </View>
      <Txt variant="meta" tone="muted">
        {source}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: SPACE.s },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
});
