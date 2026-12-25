import type { IsoDate } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { dayOfMonth, RADIUS, SPACE, TAP, Txt, weekdayLong } from "../../../../ui";
import { shortSpan } from "../blocks";
import type { Block } from "../dayTypes";
import { Press } from "../parts";
import { Serif } from "../Serif";
import { roomLine } from "./roomLine";
import type { Slate } from "./slate";
import { spokenDay } from "./spoken";
import type { WeekProps } from "./WeekColumns";

/** The same week where the text is too large for five columns: a day under the other, the open one with time and room. */
export function WeekLines({
  days,
  today,
  lit,
  slate,
  open,
  past,
  onOpen,
}: WeekProps & { open: IsoDate; past: (date: IsoDate, block: Block) => boolean }) {
  return (
    <View>
      {days.map((day) => {
        const own = day.date === open;
        const colour = (block: Block) => (past(day.date, block) ? slate.soft : slate.chalk(block.colour));
        const head = (
          <Serif size={17} colour={own ? slate.ink : slate.soft}>
            {`${day.date === today ? "Heute" : weekdayLong(day.date)} ${dayOfMonth(day.date)}.`}
          </Serif>
        );
        const none = day.blocks.length ? null : (
          <Txt variant="small" style={{ color: slate.soft }}>
            {day.free ?? "Keine Veranstaltung"}
          </Txt>
        );
        if (own)
          return (
            <View key={day.date} style={[styles.day, { borderColor: slate.line, backgroundColor: slate.open }]}>
              {head}
              {none}
              {day.blocks.map((block) => (
                <OpenClass
                  key={block.key}
                  block={block}
                  over={past(day.date, block)}
                  colour={colour(block)}
                  lit={lit.has(block.key)}
                  slate={slate}
                />
              ))}
            </View>
          );
        return (
          <Press
            key={day.date}
            onPress={() => onOpen(day.date)}
            label={spokenDay(day)}
            expanded={false}
            style={[styles.day, { borderColor: slate.line }]}
          >
            {head}
            {none}
            <View style={styles.names}>
              {day.blocks.map((block) => (
                <Folded key={block.key} block={block} colour={colour(block)} slate={slate} />
              ))}
            </View>
          </Press>
        );
      })}
    </View>
  );
}

function Folded({ block, colour, slate }: { block: Block; colour: string; slate: Slate }) {
  return (
    <View style={styles.folded}>
      <Txt variant="small" weight="semibold" strike={block.off} style={{ color: colour }}>
        {block.name}
      </Txt>
      {block.state ? (
        <Txt variant="small" style={{ color: slate.amber }}>
          {block.state}
        </Txt>
      ) : null}
      {block.unsure ? (
        <Txt variant="small" style={{ color: slate.soft }}>
          je nach Gruppe
        </Txt>
      ) : null}
    </View>
  );
}

function OpenClass({
  block,
  over,
  colour,
  lit,
  slate,
}: {
  block: Block;
  over: boolean;
  colour: string;
  lit: boolean;
  slate: Slate;
}) {
  const soft = lit ? slate.print : slate.soft;
  const amber = lit ? slate.print : slate.amber;
  const word = (text: string | null, tone: string, strike = false) =>
    text ? (
      <Txt variant="small" strike={strike} style={{ color: tone }}>
        {text}
      </Txt>
    ) : null;
  const what = [block.kind, block.group].filter(Boolean).join(", ");
  return (
    <Press
      onPress={block.open}
      label={block.spoken}
      style={[styles.class, lit ? { backgroundColor: slate.chalk(block.colour) } : null]}
    >
      <View style={styles.name}>
        <Txt
          variant="small"
          weight="semibold"
          strike={block.off}
          style={[styles.big, { color: lit ? slate.print : colour }]}
        >
          {block.name}
        </Txt>
        {word(block.timed ? shortSpan(block) : null, soft)}
      </View>
      {over ? null : (
        <View style={styles.name}>
          {word(block.was, amber)}
          {word(block.off ? null : (roomLine(block.door) ?? block.place), soft)}
          {word(roomLine(block.before), soft, true)}
          {word(what, soft)}
          {word(block.state, amber)}
          {word(block.unsure ? "je nach Gruppe" : null, soft)}
        </View>
      )}
      {word(block.chat, soft)}
    </Press>
  );
}

const styles = StyleSheet.create({
  day: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: SPACE.s,
    minHeight: TAP,
    gap: 2,
    marginHorizontal: -SPACE.s,
    paddingHorizontal: SPACE.s,
  },
  names: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.l, rowGap: 2 },
  folded: { flexDirection: "row", flexWrap: "wrap", maxWidth: "100%", columnGap: 6 },
  name: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: SPACE.m },
  class: {
    minHeight: TAP,
    justifyContent: "center",
    padding: SPACE.xs,
    marginHorizontal: -SPACE.xs,
    borderRadius: RADIUS.chip,
  },
  big: { fontSize: 14, lineHeight: 18 },
});
