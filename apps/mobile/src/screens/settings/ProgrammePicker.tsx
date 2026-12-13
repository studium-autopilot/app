import { listedProgramme, searchProgrammes, type UniversityProgramme } from "@studium-autopilot/core";
import { useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { Button } from "../../ui/Button";
import { Row } from "../../ui/Row";
import { RowGroup } from "../../ui/RowGroup";
import { SearchField } from "../../ui/SearchField";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { IN_APP_META, noProgrammeText, PROGRAMME_SEARCH_PLACEHOLDER, programmeMoreText } from "./programmeText";

/** How many matches show at once: a phone's sheet holds them under the keyboard, and typing more narrows them. */
const SHOWN = 8;

/**
 * A Studiengang picked from the University of Tübingen's programmes (`searchProgrammes`), never typed (Philip, 12.12.: typed names
 * brought requests for programmes Tübingen doesn't have). Typing narrows the list; a tap picks one and closes the keyboard. The
 * picked one stays above the field while the student types, so what goes out is always in sight: a search left without a tap
 * changes nothing. A programme the app has says so where it matters (`markInApp`): the caller leads it to the app's own setup.
 * `clear` where the programme may stay out.
 */
export function ProgrammePicker({
  label,
  value,
  onPick,
  clear,
  markInApp = true,
  autoFocus,
}: {
  label: string;
  /** The picked programme's name, "" for none. */
  value: string;
  onPick: (programme: UniversityProgramme) => void;
  clear?: { label: string; onPress: () => void };
  markInApp?: boolean;
  autoFocus?: boolean;
}) {
  const [query, setQuery] = useState("");
  const { hits, more } = searchProgrammes(query, SHOWN);
  const typed = query.trim() !== "";
  const picked = value ? (listedProgramme(value) ?? { name: value, inApp: null }) : null;
  // The picked one shows above, not twice.
  const others = hits.filter((programme) => programme.name !== value);
  const pick = (programme: UniversityProgramme) => {
    setQuery("");
    Keyboard.dismiss();
    onPick(programme);
  };
  const row = (programme: UniversityProgramme) => (
    <Row
      key={programme.name}
      title={programme.name}
      {...(markInApp && programme.inApp ? { meta: IN_APP_META } : {})}
      end={{ kind: "pick", picked: programme.name === value }}
      onPress={() => pick(programme)}
    />
  );
  return (
    <View style={styles.stack}>
      <Txt variant="label" tone="muted">
        {label}
      </Txt>
      {picked ? <RowGroup>{[row(picked)]}</RowGroup> : null}
      {picked && clear ? <Button label={clear.label} variant="quiet" small onPress={clear.onPress} /> : null}
      <SearchField value={query} onChange={setQuery} placeholder={PROGRAMME_SEARCH_PLACEHOLDER} {...(autoFocus ? { autoFocus } : {})} />
      {typed && others.length ? <RowGroup>{others.map(row)}</RowGroup> : null}
      {typed && !hits.length ? (
        <Txt variant="meta" tone="muted">
          {noProgrammeText(query)}
        </Txt>
      ) : null}
      {typed && more ? (
        <Txt variant="meta" tone="muted">
          {programmeMoreText(more)}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACE.s },
});
