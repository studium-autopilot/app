import type { ProgrammeId } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { Row, RowGroup, SPACE, Txt } from "../../ui";
import { ProgrammePicker } from "../settings/ProgrammePicker";
import {
  ALL_PROGRAMMES_SEARCH_PLACEHOLDER,
  missingProgrammeNote,
  OTHER_PROGRAMME_LABEL,
} from "../settings/programmeText";
import { offersSuggestions } from "../settings/suggestionText";

/** "Mein Studiengang fehlt": picked or not, the programme the student picked from the university's list, and what changes it. */
export interface MissingChoice {
  picked: boolean;
  onPick: () => void;
  /** The list's name of the missing programme, "" until one is picked. */
  name: string;
  onName: (name: string) => void;
}

/**
 * Under the programmes, the way in for a student whose programme the app doesn't have yet (Philip, 05.12.: "Force them to ask
 * for their Studiengang before letting them continue"): a row of its own, and once picked the university's programmes to pick
 * it from (`ProgrammePicker`, Philip, 12.12.: no typed names), which the step's button waits for, with what the app leaves out
 * until the programme comes. One the app has after all goes to `onInApp`, the same as a pick from the list above. The name goes
 * out as a "Fehlt etwas?" request when the student goes on (`services/programmeRequest.ts`); the Windows app keeps it, as it
 * sends no "Fehlt etwas?".
 */
export function MissingProgramme({
  choice,
  query,
  onInApp,
}: {
  choice: MissingChoice;
  /** What the search above the programmes holds; the university's list then answers to it instead of a field of its own. */
  query?: string;
  onInApp: (programme: ProgrammeId) => void;
}) {
  return (
    <View style={styles.stack}>
      <RowGroup>
        <Row title={OTHER_PROGRAMME_LABEL} end={{ kind: "pick", picked: choice.picked }} onPress={choice.onPick} />
      </RowGroup>
      {choice.picked ? (
        <>
          <ProgrammePicker
            label="Welcher Studiengang?"
            value={choice.name}
            placeholder={ALL_PROGRAMMES_SEARCH_PLACEHOLDER}
            {...(query === undefined ? {} : { query })}
            onPick={(programme) => (programme.inApp ? onInApp(programme.inApp) : choice.onName(programme.name))}
          />
          <Txt variant="meta" tone="muted">
            {missingProgrammeNote(offersSuggestions(desktopScreens()))}
          </Txt>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.m },
});
