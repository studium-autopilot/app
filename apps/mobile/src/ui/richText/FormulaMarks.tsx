/** The drawn parts of a formula: the root's sign and brackets as tall as what they hold. */
import { StyleSheet, Text, View } from "react-native";
import { AXIS_SHIFT, GLYPH, ROOT, rule } from "./formulaBox";
import { FORMULA_FONT } from "./formulaFont";

/** A straight stroke between two points, `thickness` wide: React Native draws no lines, a turned box is one. */
function Stroke({ from, to, thickness, color }: { from: Point; to: Point; thickness: number; color: string }) {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy) + thickness / 2;
  return (
    <View
      style={[
        styles.stroke,
        {
          width: length,
          height: thickness,
          left: (from.x + to.x) / 2 - length / 2,
          top: (from.y + to.y) / 2 - thickness / 2,
          backgroundColor: color,
          transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
        },
      ]}
    />
  );
}

interface Point {
  x: number;
  y: number;
}

/** √ without its bar, `height` tall; the bar is the body's top border and starts where the long stroke ends. */
export function RootSign({ height, size, color }: { height: number; size: number; color: string }) {
  const width = ROOT.width * size;
  const thin = rule(size);
  const points: [Point, Point, Point, Point] = [
    { x: width * 0.06, y: height - size * 0.42 },
    { x: width * 0.26, y: height - size * 0.52 },
    { x: width * 0.52, y: height - thin / 2 },
    { x: width, y: thin / 2 },
  ];
  return (
    <View style={{ width, height }}>
      <Stroke from={points[0]} to={points[1]} thickness={thin} color={color} />
      <Stroke from={points[1]} to={points[2]} thickness={thin * 1.7} color={color} />
      <Stroke from={points[2]} to={points[3]} thickness={thin} color={color} />
    </View>
  );
}

const STRAIGHT = /^[[\]|‖⌊⌋⌈⌉]$/;

/** A bracket `height` tall: straight ones drawn with borders, curved ones the font's own, stretched. */
export function Bracket({ mark, height, size, color }: { mark: string; height: number; size: number; color: string }) {
  if (!mark) return null;
  if (STRAIGHT.test(mark)) {
    const thin = rule(size) * 1.2;
    const foot = mark === "|" || mark === "‖" ? 0 : size * 0.2;
    const left = "[⌊⌈|‖".includes(mark);
    return (
      <View
        style={{
          width: mark === "‖" ? size * 0.22 : foot || thin,
          height,
          marginHorizontal: size * 0.08,
          borderColor: color,
          borderLeftWidth: left ? thin : 0,
          borderRightWidth: !left || mark === "‖" ? thin : 0,
          borderTopWidth: foot && !"⌊⌋".includes(mark) ? thin : 0,
          borderBottomWidth: foot && !"⌈⌉".includes(mark) ? thin : 0,
        }}
      />
    );
  }
  const stretch = Math.max(1, height / (0.94 * size));
  return (
    <View style={[styles.curved, { height }]}>
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: FORMULA_FONT,
          fontSize: size,
          lineHeight: GLYPH.line * size,
          color,
          // Its middle to the axis first, then stretched about it.
          transform: [{ scaleY: stretch }, { translateY: -AXIS_SHIFT * size }],
        }}
      >
        {mark}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stroke: { position: "absolute" },
  curved: { justifyContent: "center" },
});
