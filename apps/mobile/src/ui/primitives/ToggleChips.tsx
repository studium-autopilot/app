import { ChipRow } from "./ChoiceChips";

/**
 * A wrapping row of things to switch on and off (the first start's groups): `ChoiceChips`' shape, several at once, each chosen
 * one in the `selection` tone with a checkmark, in the Obsidian set in its ring too (`SelectionRing`). Where a list of rows would run past one phone screen.
 */
export function ToggleChips({
  options,
  chosen,
  onToggle,
  label,
}: {
  options: readonly { key: string; label: string }[];
  chosen: ReadonlySet<string>;
  onToggle: (key: string, on: boolean) => void;
  label?: string;
}) {
  return (
    <ChipRow
      options={options}
      isSelected={(key) => chosen.has(key)}
      onPress={(key, on) => onToggle(key, !on)}
      label={label}
      multi
    />
  );
}
