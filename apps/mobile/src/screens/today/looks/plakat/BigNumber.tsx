import { StyleSheet, View } from "react-native";
import { displayWidth, ON_FIELD, SPACE, textWidth, Txt, TYPE } from "../../../../ui";
import type { Day } from "../dayTypes";
import { Serif, serifFit } from "../Serif";
import { paleOn } from "./onField";
import { usePoster } from "./usePoster";

const UNIT = 28;
/** The number at the default text size, on a tall phone and a short one. */
const TALL = { full: 148, less: 112, far: 118 };
const SHORT = { full: 104, less: 84, far: 100 };
/** However large the text, the number is large already. */
const GROWTH = 1.15;
/** Smaller than this share of its size, the number takes the line alone and its unit goes under it. */
const LEAST = 0.62;

/**
 * The poster's one number, as large as its line allows, with its unit and what follows it at its foot. `title`: the phrase
 * goes on in the serif, in a break. `size`: `less` leaves room for the registration's strip, `far` for the calendar.
 */
export function BigNumber({
  big,
  title,
  size: kind,
  field,
}: {
  big: Day["big"];
  title?: string;
  size: keyof typeof TALL;
  field: string;
}) {
  const { width, short, serif, meta } = usePoster();
  const { before, value, unit, after } = big;
  const wanted = (short ? SHORT : TALL)[kind] * Math.min(1, GROWTH / serif);
  const titleSize = title ? serifFit(title, short ? 28 : 32, title && width < 300 ? width * 0.62 : width, serif) : 0;
  const unitWide = unit ? displayWidth(unit, UNIT) * serif : 0;
  const beside = Math.max(
    unitWide,
    after ? textWidth(after, "regular", TYPE.body) * meta : 0,
    title ? displayWidth(title, titleSize) * serif * 1.03 : 0,
  );
  const next = serifFit(value, wanted, width - (beside ? beside + SPACE.m : 0), serif);
  const under = next < wanted * LEAST;
  // The unit alone nearly always finds room beside the number; what is longer goes under both.
  const unitUnder = under && serifFit(value, wanted, width - unitWide - SPACE.m, serif) < wanted * LEAST;
  const size = under ? serifFit(value, wanted, width - (unitUnder ? 0 : unitWide + SPACE.m), serif) : next;
  const pale = paleOn(field);
  const unitText = unit ? (
    <Serif size={UNIT} colour={ON_FIELD.ink} leading={1.2}>
      {unit}
    </Serif>
  ) : null;
  const rest = (
    <>
      {title ? (
        <Serif size={titleSize} colour={ON_FIELD.ink} leading={1.15} wraps>
          {title}
        </Serif>
      ) : null}
      {after ? (
        <Txt tabular style={{ color: pale }}>
          {after}
        </Txt>
      ) : null}
    </>
  );
  return (
    <View>
      {before ? (
        <Txt variant="rowTitle" style={{ color: pale }}>
          {before}
        </Txt>
      ) : null}
      <View style={styles.row}>
        {/* The digits' foot, not the line's, is what the words beside them stand on. */}
        <Serif size={size} colour={ON_FIELD.ink} leading={0.96} style={{ marginLeft: -size * 0.03 }}>
          {value}
        </Serif>
        {beside && !unitUnder ? (
          <View style={{ paddingBottom: size * serif * 0.1 }}>
            {unitText}
            {under ? null : rest}
          </View>
        ) : null}
      </View>
      {unitUnder ? unitText : null}
      {under ? rest : null}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", alignItems: "flex-end", gap: SPACE.m } });
