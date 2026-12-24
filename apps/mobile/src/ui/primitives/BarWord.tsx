import { Text } from "react-native";

/** A word in the bar or the narrow sidebar, at a size of its own: five beside each other can't grow as far as the page's text does. */
export function BarWord({
  size,
  strong,
  colour,
  children,
}: {
  size: number;
  strong: boolean;
  colour: string;
  children: string;
}) {
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={1}
      style={{
        fontSize: size,
        lineHeight: Math.round(size * 1.25),
        fontWeight: strong ? "600" : "500",
        fontVariant: ["tabular-nums"],
        color: colour,
      }}
    >
      {children}
    </Text>
  );
}
