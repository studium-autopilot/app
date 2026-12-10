/**
 * TEST FIXTURE, not part of the app: the week widget's layout as the embedded runtime-3 bundle (463b7e53) and every installed
 * app before 17.11. ran it, `WeekWidget.tsx` of `dd081ffd^` (the layout function and its styling unchanged, only its types and
 * its export). An app that falls back to that bundle draws the props the current app wrote with it; `WeekWidget.test.ts` runs
 * this function with them, so a change to the props can't turn the widget into a red "Error" box.
 *
 * Large widget "Woche": Monday to Friday of the plan week as a grid of two-hour blocks, with module colours, exceptions in `warn`,
 * today's column tinted and a legend of the week's modules. Runtime rules for the layout function: see `NextDateWidget.tsx`.
 */
import { HStack, Rectangle, RoundedRectangle, Spacer, Text, VStack } from "@expo/ui/swift-ui";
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
import type { OldWeekCell as WeekCell, SwatchKey, WidgetColours } from "../props";

interface WeekDay {
  key: string;
  label: string;
  today: boolean;
  blocks: WeekCell[][];
}

interface WeekProps {
  colours: WidgetColours;
  heading: string;
  weekLabel: string;
  hours: string[];
  days: WeekDay[];
  legend: { code: string; swatch: SwatchKey }[];
  empty: string;
}

const WeekWidget =(props: WeekProps, environment: WidgetEnvironment) => {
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

  const cellView = (cell: WeekCell) => {
    const s = c.swatches[cell.swatch] || c.swatches.n;
    const boxModifiers = [grow, background(s.fill)];
    if (cell.outlined) boxModifiers.push(border({ content: s.edge, width: 1 }));
    boxModifiers.push(clipShape("roundedRectangle", 3));
    const titleModifiers = [font({ size: 10, weight: "semibold" }), foregroundStyle(s.text), lineLimit(1), minimumScaleFactor(0.6)];
    if (cell.struck) titleModifiers.push(strikethrough({ isActive: true, pattern: "solid" }));
    return (
      <HStack key={cell.key} spacing={0} modifiers={boxModifiers}>
        <Rectangle modifiers={[foregroundStyle(s.edge), frame({ width: 3 })]} />
        <VStack alignment="leading" spacing={0} modifiers={[padding({ leading: 3, trailing: 1, top: 2 }), frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" })]}>
          {cell.title ? <Text modifiers={titleModifiers}>{cell.title}</Text> : null}
          {cell.detail ? (
            <Text modifiers={[font({ size: 9 }), foregroundStyle(cell.flagged ? s.text : c.muted), lineLimit(1), minimumScaleFactor(0.6)]}>{cell.detail}</Text>
          ) : null}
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
      <HStack spacing={3}>
        <Spacer modifiers={[frame({ width: 14 })]} />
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
        <HStack spacing={3} alignment="top" modifiers={[grow]}>
          <VStack spacing={2} modifiers={[frame({ width: 14 }), frame({ maxHeight: Infinity })]}>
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
      {props.legend.length > 0 ? (
        <HStack spacing={8}>
          {props.legend.map((entry) => (
            <HStack key={"l" + entry.code} spacing={3}>
              <RoundedRectangle cornerRadius={2} modifiers={[foregroundStyle((c.swatches[entry.swatch] || c.swatches.n).edge), frame({ width: 9, height: 9 })]} />
              <Text modifiers={[font({ size: 10 }), foregroundStyle(c.muted), lineLimit(1)]}>{entry.code}</Text>
            </HStack>
          ))}
        </HStack>
      ) : null}
    </VStack>
  );
};

export default WeekWidget;
