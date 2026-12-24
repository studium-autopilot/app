import { View } from "react-native";
import { Icon } from "./Icon";
import { ICON } from "../tokens/iconSize";
import { useTheme } from "../tokens/useTheme";

/**
 * The end of a row that opens a page outside the app (a website, the textbook): `safari` in `faint`, where a chevron would say "in the app". A
 * screen reader hears it after the row's words, as the symbol alone says it.
 */
export function SafariEnd() {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel="öffnet den Browser">
      <Icon name="safari" size={ICON.symbol} color={colors.faint} />
    </View>
  );
}
