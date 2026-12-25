import type { IsoDate } from "@studium-autopilot/core";
import { StyleSheet, useWindowDimensions } from "react-native";
import { Press } from "../parts";
import { SPACE, textScale, Txt } from "../../../../ui";
import type { Block, Day, Deadline } from "../dayTypes";
import type { WeekDay } from "./cells";
import { whenOf } from "./loose";
import type { Slate } from "./slate";
import { useUnfold } from "./useUnfold";
import { layWeek, weekHeight } from "./weekLayout";
import { WeekColumns } from "./WeekColumns";
import { WeekLines } from "./WeekLines";

/** The week on the board: one day open, the others folded; at large text the days under each other. */
export function BoardWeek({
  day,
  days,
  slate,
  width,
  most,
  last,
}: {
  day: Day;
  days: readonly WeekDay[];
  slate: Slate;
  width: number;
  /** The height its hours may take; where they need more, the classes are written shorter. */
  most: number;
  /** The height from which on it pushes the next deadline off the first screen: then the deadline stands over the week too. */
  last: number;
}) {
  const { open, from, way, unfold } = useUnfold(day.date);
  const scale = textScale("small", useWindowDimensions().fontScale);
  const past = (date: IsoDate, block: Block) =>
    date < day.today || (date === day.today && block.timed && block.end <= day.minute);
  // The class the top of the board speaks of, and what runs beside it.
  const lit = new Set([day.lead, ...day.beside].map((block) => block?.key));
  const lay = (date: IsoDate, dense: boolean) => layWeek(days, date, { width, scale, dense, lit }, past);
  // Decided by the day the page draws, so that another one opens in the same writing.
  const drawn = lay(day.date, false);
  const dense = drawn !== null && weekHeight(drawn) > most;
  const layout = lay(open, dense);
  const before = open === from ? layout : lay(from, dense);
  const parts = { days, today: day.today, lit, slate, scale, onOpen: unfold };
  const now = lay(day.date, dense);
  const pushed = !now || weekHeight(now) > last;
  return (
    <>
      {pushed && day.test ? <Due item={day.test} colour={slate.exam} slate={slate} /> : null}
      {pushed && day.deadline ? (
        <Due item={day.deadline} kind="Nächste Frist: " colour={slate.amber} slate={slate} />
      ) : null}
      {layout && before ? (
        <WeekColumns {...parts} layout={layout} before={before} way={way} />
      ) : (
        <WeekLines {...parts} open={open} past={past} />
      )}
    </>
  );
}

function Due({ item, kind = "", colour, slate }: { item: Deadline; kind?: string; colour: string; slate: Slate }) {
  return (
    <Press
      onPress={item.open}
      label={`${kind}${item.title}, ${item.when}`}
      reach={{ top: 14, bottom: 12 }}
      style={styles.due}
    >
      <Txt variant="meta" weight="semibold" style={{ color: colour }}>
        {item.title}
      </Txt>
      <Txt variant="meta" style={{ color: slate.ink }}>
        {whenOf(item)}
      </Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  due: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.s },
});
