/**
 * Large widget "Woche": Monday to Friday of the plan week as a grid of two-hour blocks, with module colours, exceptions in `warn`
 * and today's column tinted. Every box names its module in lines the app set for it (`weekBox.ts`), sessions sharing a block in
 * one box that lists them (`weekShared.ts`), so there is no legend and the grid takes the widget's height. The numbers here are
 * `WEEK_LAYOUT`'s: change both together. Runtime rules for the layout function: see `NextDateWidget.tsx`.
 */
import { HStack, Rectangle, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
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
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { OldWeekCell, WeekCell, WeekDay, WeekGroup, WeekLine, WeekProps } from "./props";

const WeekWidget = (props: WeekProps, environment: WidgetEnvironment) => {
  "widget";
  const grow = frame({ maxWidth: Infinity, maxHeight: Infinity });
  if (!props || !props.colours) {
    return (
      <VStack modifiers={[grow, containerBackground({ type: "material", material: "regular" }, "widget")]}>
        <Text modifiers={[font({ size: 13 }), foregroundStyle({ type: "hierarchical", style: "secondary" })]}>
          Noch keine Termine
        </Text>
      </VStack>
    );
  }
  const c = environment.colorScheme === "dark" ? props.colours.dark : props.colours.light;

  const lineView = (line: WeekLine, index: number, colour: string, struck: boolean) => {
    const name = line.tone === "name";
    const weight = name ? "semibold" : line.tone === "note" ? "bold" : "regular";
    const modifiers = [font({ size: 10, weight }), foregroundStyle(colour), lineLimit(1), minimumScaleFactor(0.6)];
    if (name && struck) modifiers.push(strikethrough({ isActive: true, pattern: "solid" }));
    const text = (
      <Text key={"t" + index} modifiers={modifiers}>
        {line.text}
      </Text>
    );
    if (!line.after) return text;
    return (
      <HStack key={"t" + index} spacing={0}>
        {text}
        <Text modifiers={[font({ size: 10 }), foregroundStyle(c.muted), lineLimit(1), minimumScaleFactor(0.6)]}>
          {line.after}
        </Text>
      </HStack>
    );
  };

  // A module in a shared box: its colour as a bar down its lines (12 pt each), its name in the colour a box of its own gives it;
  // a changed one's name in the text colour and its note in the change's.
  const groupView = (group: WeekGroup) => {
    const s = c.swatches[group.swatch] || c.swatches.n;
    const lines = group.lines.map((line, index) => {
      const colour =
        line.tone === "name"
          ? group.flagged
            ? c.text
            : s.text
          : line.tone === "note"
            ? group.flagged
              ? s.text
              : c.text
            : c.muted;
      return lineView(line, index, colour, group.struck);
    });
    return (
      <HStack key={group.key} spacing={2} alignment="top">
        <Rectangle
          modifiers={[
            foregroundStyle(s.edge),
            frame({ width: 3, height: Math.max(8, group.lines.length * 12 - 4) }),
            padding({ top: 2 }),
          ]}
        />
        <VStack alignment="leading" spacing={0}>
          {lines}
        </VStack>
      </HStack>
    );
  };

  // Sessions sharing a block: one box on the neutral fill, framed, that lists them by module (`weekShared.ts`), as Heute's week.
  const sharedView = (cell: WeekCell) => {
    const s = c.swatches.quiet;
    return (
      <VStack
        key={cell.key}
        alignment="leading"
        spacing={0}
        modifiers={[
          padding({ leading: 1, trailing: 1, top: 2 }),
          frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" }),
          background(s.fill),
          border({ content: s.edge, width: 1 }),
          clipShape("roundedRectangle", 3),
        ]}
      >
        {cell.groups.map(groupView)}
        {cell.more ? (
          // The sessions it doesn't name, as a name is set (in the room's grey under "HS 22", "+2" read as two more rooms);
          // props written for the first layout of 18.11. have no `moreLabel`.
          <Text
            modifiers={[
              font({ size: 10, weight: "semibold" }),
              foregroundStyle(c.text),
              lineLimit(1),
              minimumScaleFactor(0.6),
              accessibilityLabel(cell.moreLabel || cell.more),
            ]}
          >
            {cell.more}
          </Text>
        ) : null}
      </VStack>
    );
  };

  const cellView = (given: WeekCell | OldWeekCell) => {
    // Props the app wrote before this layout (until its next timeline update) have no shared boxes (before 18.11.), or a title
    // and a detail in place of lines (before 17.11.).
    if ("shared" in given && given.shared) return sharedView(given);
    let lines: WeekLine[] = [];
    if ("lines" in given) {
      lines = given.lines;
    } else {
      if (given.title) lines.push({ text: given.title, tone: "name", after: "" });
      if (given.detail) lines.push({ text: given.detail, tone: "room", after: "" });
    }
    const s = c.swatches[given.swatch] || c.swatches.n;
    const boxModifiers = [grow, background(s.fill)];
    if (given.outlined) boxModifiers.push(border({ content: s.edge, width: 1 }));
    boxModifiers.push(clipShape("roundedRectangle", 3));
    return (
      <HStack key={given.key} spacing={0} modifiers={boxModifiers}>
        <Rectangle modifiers={[foregroundStyle(s.edge), frame({ width: 3 })]} />
        <VStack
          alignment="leading"
          spacing={0}
          modifiers={[
            padding({ leading: 1, trailing: 1, top: 2 }),
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" }),
          ]}
        >
          {lines.map((line, index) =>
            lineView(line, index, line.tone === "name" || given.flagged ? s.text : c.muted, given.struck),
          )}
        </VStack>
      </HStack>
    );
  };

  const dayView = (day: WeekDay) => {
    const ground = day.today ? c.today : c.card;
    return (
      <VStack
        key={day.key}
        spacing={2}
        modifiers={[grow, background(ground, shapes.roundedRectangle({ cornerRadius: 4 }))]}
      >
        {day.blocks.map((cells, index) => (
          <HStack key={day.key + "-" + index} spacing={1} modifiers={[grow]}>
            {cells.length > 0 ? cells.map(cellView) : <Rectangle modifiers={[foregroundStyle(ground)]} />}
          </HStack>
        ))}
      </VStack>
    );
  };

  return (
    <VStack
      alignment="leading"
      spacing={4}
      modifiers={[grow, containerBackground(c.card, "widget"), widgetURL("studiumautopilot://")]}
    >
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
              <Text
                key={"h" + hour}
                modifiers={[
                  font({ size: 9 }),
                  monospacedDigit(),
                  foregroundStyle(c.faint),
                  frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topTrailing" }),
                ]}
              >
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

export default createWidget<WeekProps>("WeekWidget", WeekWidget);
