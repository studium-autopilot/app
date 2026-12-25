import { SymbolView, type SFSymbol } from "expo-symbols";
import type { ColorValue, StyleProp, ViewStyle } from "react-native";
import { ICON } from "../tokens/iconSize";
import { useTheme } from "../tokens/useTheme";

export interface IconProps {
  name: SFSymbol;
  size?: number;
  color?: ColorValue;
  weight?: "regular" | "medium" | "semibold";
  style?: StyleProp<ViewStyle>;
}

/**
 * SF Symbol in the line style; colour from the theme (muted by default). A screen reader never hears it: iOS names every symbol
 * after its picture ("iTunes U" for a graduation cap) and a row said that before its own words. What only a symbol shows, the row
 * or button around it says in its label.
 */
export function Icon({ name, size = ICON.row, color, weight = "regular", style }: IconProps) {
  const { colors } = useTheme();
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color ?? colors.muted}
      weight={weight}
      style={[{ width: size, height: size }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
