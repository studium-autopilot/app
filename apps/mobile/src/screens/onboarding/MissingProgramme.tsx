import { SUGGESTION_LIMITS } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { Row } from "../../ui/Row";
import { RowGroup } from "../../ui/RowGroup";
import { Txt } from "../../ui/Text";
import { TextField } from "../../ui/TextField";
import { SPACE } from "../../ui/theme";
import { missingProgrammeNote, OTHER_PROGRAMME_LABEL } from "../settings/programmeText";
import { lengthProblem, offersSuggestions } from "../settings/suggestionText";

/** "Mein Studiengang fehlt": picked or not, the name the student typed, and what changes it. */
export interface MissingChoice {
  picked: boolean;
  onPick: () => void;
  name: string;
  onName: (name: string) => void;
}

/**
 * Under the programmes, the way in for a student whose programme the app doesn't have yet (Philip, 05.12.: "Force them to ask
 * for their Studiengang before letting them continue"): a row of its own, and once picked the field for its name, which the
 * step's button waits for, with what the app leaves out until the programme comes. The name goes out as a "Fehlt etwas?"
 * request when the student goes on (`services/programmeRequest.ts`); the Windows app keeps it, as it sends no "Fehlt etwas?".
 */
export function MissingProgramme({ choice }: { choice: MissingChoice }) {
  return (
    <View style={styles.stack}>
      <RowGroup>
        <Row title={OTHER_PROGRAMME_LABEL} end={{ kind: "pick", picked: choice.picked }} onPress={choice.onPick} />
      </RowGroup>
      {choice.picked ? (
        <>
          <TextField
            label="Welcher Studiengang?"
            value={choice.name}
            onChangeText={choice.onName}
            accessibilityLabel="Welcher Studiengang?"
            placeholder="z. B. B.Sc. Psychologie"
            autoCapitalize="words"
            returnKeyType="done"
            problem={lengthProblem(choice.name, SUGGESTION_LIMITS.programme)}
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
