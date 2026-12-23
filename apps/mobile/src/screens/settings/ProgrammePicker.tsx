import {
  listedProgramme,
  searchProgrammes,
  UNIVERSITY_PROGRAMMES,
  type UniversityProgramme,
} from "@studium-autopilot/core";
import { useMemo, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { Button, Row, RowGroup, SearchField, SPACE, Txt } from "../../ui";
import { IN_APP_META, noProgrammeText, PROGRAMME_SEARCH_PLACEHOLDER, programmeMoreText } from "./programmeText";

/** How many matches show at once: a phone's sheet holds them under the keyboard, and typing more narrows them. */
const SHOWN = 8;

/**
 * Matches for `query` excluding the already picked `value` before applying `limit`, so a full page of other matches renders and
 * `more` counts only the remaining unshown ones. `pickedOnly` is true when `value` itself was the sole match.
 */
export function programmePickerMatches(
  query: string,
  value: string,
  limit = SHOWN,
  programmes: readonly UniversityProgramme[] = UNIVERSITY_PROGRAMMES,
): { hits: UniversityProgramme[]; more: number; pickedOnly: boolean } {
  const pool = value ? programmes.filter((programme) => programme.name !== value) : programmes;
  const { hits, more } = searchProgrammes(query, limit, pool);
  if (hits.length > 0 || !value || query.trim() === "") return { hits, more, pickedOnly: false };
  const picked = programmes.find((programme) => programme.name === value) ?? { name: value, inApp: null };
  const pickedOnly = searchProgrammes(query, 1, [picked]).hits.length > 0;
  return { hits, more, pickedOnly };
}

/**
 * A Studiengang picked from the University of Tübingen's programmes (`searchProgrammes`), never typed (Philip, 12.12.: typed names
 * brought requests for programmes Tübingen doesn't have). Typing narrows the list; a tap picks one and closes the keyboard. The
 * picked one stays above the field while the student types, so what goes out is always in sight: a search left without a tap
 * changes nothing. A programme the app has says so where it matters (`markInApp`): the caller leads it to the app's own setup.
 * `clear` where the programme may stay out. With `query` the caller's own search field above drives the list, and this one has
 * none.
 */
export function ProgrammePicker({
  label,
  value,
  onPick,
  clear,
  markInApp = true,
  autoFocus,
  placeholder = PROGRAMME_SEARCH_PLACEHOLDER,
  query: given,
}: {
  label: string;
  /** The picked programme's name, "" for none. */
  value: string;
  onPick: (programme: UniversityProgramme) => void;
  clear?: { label: string; onPress: () => void };
  markInApp?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  query?: string;
}) {
  const [typedHere, setQuery] = useState("");
  const query = given ?? typedHere;
  const typed = query.trim() !== "";
  const picked = value ? (listedProgramme(value) ?? { name: value, inApp: null }) : null;
  // The picked one shows above, not twice; exclude it before limiting so SHOWN rows render and `more` stays exact.
  const { hits, more, pickedOnly } = useMemo(() => programmePickerMatches(query, value, SHOWN), [query, value]);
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
      {given === undefined ? (
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder={placeholder}
          {...(autoFocus ? { autoFocus } : {})}
        />
      ) : null}
      {typed && hits.length ? <RowGroup>{hits.map(row)}</RowGroup> : null}
      {typed && !hits.length ? (
        <Txt variant="meta" tone="muted">
          {pickedOnly ? "Schon ausgewählt." : noProgrammeText(query)}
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
