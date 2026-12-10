/**
 * TEST FIXTURE, not part of the app: the week widget's layout as installed apps ran it from 17.11. until shared boxes
 * (`WeekWidget.tsx` of `ee5d5ed5`: the layout function and its styling unchanged, only its imports and its export). An app that falls back to that bundle draws the props the current
 * app wrote with it; `WeekWidget.test.ts` runs this function with them.
 *
 * Large widget "Woche": Monday to Friday of the plan week as a grid of two-hour blocks, with module colours, exceptions in `warn`
 * and today's column tinted. Every box names its module in lines the app set for it (`weekBox.ts`), so there is no legend and the
 * grid takes the widget's height. The numbers here are `WEEK_LAYOUT`'s: change both together. Runtime rules for the layout
 * function: see `NextDateWidget.tsx`.
 */
import { HStack, Rectangle, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  background,
  border,
  clipShape,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
  shapes,
  strikethrough,
} from "@expo/ui/swift-ui/modifiers";
import type { WidgetEnvironment } from "expo-widgets";
import type { OldWeekCell, Swatch, WeekCell as CurrentCell, WeekDay as CurrentDay, WeekLine, WeekProps as CurrentProps } from "../props";

/** The cell as that layout knew it: without the shared box's fields. */
type WeekCell = Omit<CurrentCell, "shared" | "groups" | "more" | "moreLabel">;
type WeekDay = Omit<CurrentDay, "blocks"> & { blocks: (WeekCell | OldWeekCell)[][] };
type WeekProps = Omit<CurrentProps, "days"> & { days: WeekDay[] };

const WeekWidget = (props: WeekProps, environment: WidgetEnvironment) => {
  "widget";
  const grow = frame({ maxWidth: Infinity, maxHeight: Infinity });
  if (!props || !props.colours) {
    return (
      <VStack modifiers={[grow, containerBackground({ type: "material", material: "regular" }, "widget")]}>
        <Text modifiers={[font({ size: 13 }), foregroundStyle({ type: "hierarchical", style: "secondary" })]}>Noch keine Termine</Text>
      </VStack>
    );
  }
  const c = environment.colorScheme === "dark" ? props.colours.dark : props.colours.light;

  const lineView = (line: WeekLine, index: number, cell: WeekCell, s: Swatch) => {
    const name = line.tone === "name";
    const colour = name || cell.flagged ? s.text : c.muted;
    const weight = name ? "semibold" : line.tone === "note" ? "bold" : "regular";
    const modifiers = [font({ size: 10, weight }), foregroundStyle(colour), lineLimit(1), minimumScaleFactor(0.6)];
    if (name && cell.struck) modifiers.push(strikethrough({ isActive: true, pattern: "solid" }));
    const text = <Text key={"t" + index} modifiers={modifiers}>{line.text}</Text>;
    if (!line.after) return text;
    return (
      <HStack key={"t" + index} spacing={0}>
        {text}
        <Text modifiers={[font({ size: 10 }), foregroundStyle(c.muted), lineLimit(1), minimumScaleFactor(0.6)]}>{line.after}</Text>
      </HStack>
    );
  };

  const cellView = (given: WeekCell | OldWeekCell) => {
    // Props the app wrote before this layout (until its next timeline update) have a title and a detail in place of lines.
    let cell: WeekCell;
    if ("lines" in given) {
      cell = given;
    } else {
      const lines: WeekLine[] = [];
      if (given.title) lines.push({ text: given.title, tone: "name", after: "" });
      if (given.detail) lines.push({ text: given.detail, tone: "room", after: "" });
      cell = { key: given.key, swatch: given.swatch, outlined: given.outlined, lines, title: given.title, detail: given.detail, flagged: given.flagged, struck: given.struck };
    }
    const s = c.swatches[cell.swatch] || c.swatches.n;
    const boxModifiers = [grow, background(s.fill)];
    if (cell.outlined) boxModifiers.push(border({ content: s.edge, width: 1 }));
    boxModifiers.push(clipShape("roundedRectangle", 3));
    return (
      <HStack key={cell.key} spacing={0} modifiers={boxModifiers}>
        <Rectangle modifiers={[foregroundStyle(s.edge), frame({ width: 3 })]} />
        <VStack alignment="leading" spacing={0} modifiers={[padding({ leading: 1, trailing: 1, top: 2 }), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" })]}>
          {cell.lines.map((line, index) => lineView(line, index, cell, s))}
        </VStack>
      </HStack>
    );
  };

  const dayView = (day: WeekDay) => {
    const ground = day.today ? c.today : c.card;
    return (
      <VStack key={day.key} spacing={2} modifiers={[grow, background(ground, shapes.roundedRectangle({ cornerRadius: 4 }))]}>
        {day.blocks.map((cells, index) => (
          <HStack key={day.key + "-" + index} spacing={1} modifiers={[grow]}>
            {cells.length > 0 ? cells.map(cellView) : <Rectangle modifiers={[foregroundStyle(ground)]} />}
          </HStack>
        ))}
      </VStack>
    );
  };

  return (
    <VStack alignment="leading" spacing={4} modifiers={[grow, containerBackground(c.card, "widget")]}>
      <HStack>
        <Text modifiers={[font({ size: 13, weight: "semibold" }), foregroundStyle(c.text)]}>{props.heading}</Text>
        <Spacer />
        <Text modifiers={[font({ size: 12 }), monospacedDigit(), foregroundStyle(c.muted)]}>{props.weekLabel}</Text>
      </HStack>
      <HStack spacing={2}>
        <Spacer modifiers={[frame({ width: 12 })]} />
        {props.days.map((day) => (
          <Text
            key={day.key}
            modifiers={[
              font({ size: 11, weight: day.today ? "bold" : "semibold" }),
              foregroundStyle(day.today ? c.accentText : c.muted),
              lineLimit(1),
              minimumScaleFactor(0.7),
              frame({ maxWidth: Infinity }),
            ]}
          >
            {day.label}
          </Text>
        ))}
      </HStack>
      {props.hours.length > 0 ? (
        <HStack spacing={2} alignment="top" modifiers={[grow]}>
          <VStack spacing={2} modifiers={[frame({ width: 12 }), frame({ maxHeight: Infinity })]}>
            {props.hours.map((hour) => (
              <Text key={"h" + hour} modifiers={[font({ size: 9 }), monospacedDigit(), foregroundStyle(c.faint), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topTrailing" })]}>
                {hour}
              </Text>
            ))}
          </VStack>
          {props.days.map(dayView)}
        </HStack>
      ) : (
        <VStack modifiers={[grow]}>
          <Text modifiers={[font({ size: 13 }), foregroundStyle(c.muted)]}>{props.empty}</Text>
        </VStack>
      )}
    </VStack>
  );
};

export default WeekWidget;
