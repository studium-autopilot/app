import type { MailAddress } from "@studium-autopilot/uni";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { DenseRow, RowGroup, SPACE, TextField } from "../../ui";
import { suggestions, typedLast, withPerson } from "./mailContacts";
import { addressField } from "./mailText";

/** An, Kopie or Blindkopie: addresses as text, with the people the student may mean under the field while they type. */
export function RecipientField({
  label,
  value,
  onChange,
  problem,
  onLeave,
  people,
  chosen,
  editable,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  problem: string | null;
  onLeave: () => void;
  people: readonly MailAddress[];
  /** Every recipient the mail has already. */
  chosen: readonly string[];
  /** Not while the mail is on its way. */
  editable: boolean;
  autoFocus?: boolean;
}) {
  // Not for what a reply filled in: only what the student types asks for people.
  const [typing, setTyping] = useState(false);
  const offered = typing && editable ? suggestions(people, typedLast(value), chosen) : [];
  return (
    <View style={styles.field}>
      <TextField
        label={label}
        value={value}
        onChangeText={(text) => {
          setTyping(true);
          onChange(text);
        }}
        problem={offered.length ? null : problem}
        onBlur={onLeave}
        autoFocus={autoFocus}
        editable={editable}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        keyboardType="email-address"
      />
      {offered.length ? (
        <RowGroup>
          {offered.map((person) => (
            <DenseRow
              key={person.address}
              title={person.name ?? person.address}
              meta={person.name ? person.address : undefined}
              accessibilityLabel={`${person.name ?? person.address} als Empfänger`}
              onPress={() => {
                setTyping(false);
                onChange(withPerson(value, addressField([person])));
              }}
            />
          ))}
        </RowGroup>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ field: { gap: SPACE.xs } });
