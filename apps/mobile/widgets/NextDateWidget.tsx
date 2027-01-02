/**
 * Widget "Nächste Frist": the next deadline, exam or interim test. Small on the home screen, tinted in its event-kind colour like
 * the "Nächste Frist" tile on Heute. On the lock screen in one colour, as iOS draws it there: the kind and module code, the days
 * to go and the date (rectangular), days to go in a dial (round), or one line above the clock (inline).
 *
 * A tap opens the date (`widgetURL`, a link of the app's own scheme, which `+native-intent` holds until the app is ready).
 *
 * The layout function carries the "widget" directive: Babel turns it into a string that the widget extension evaluates in its own
 * JavaScript runtime, where only its arguments and the @expo/ui components and modifiers exist. So it must not use imports at
 * runtime, module constants or helpers from outside, and it sticks to plain syntax (no spreads, no array destructuring), which
 * needs no Babel helpers. Texts and colours arrive finished in the props (`props.ts`); the title and the lock screen's head come
 * set into lines for this device's widget, with their size (`fit.ts`, whose numbers this layout draws with: change both together).
 * The display serif keeps the size the layout is set for: grown with Dynamic Type, it cut the date ("Mo 2…") and pushed the title
 * out (simulator, AX5, 23.11.).
 */
import { AccessoryWidgetBackground, Circle, HStack, Spacer, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  containerBackground,
  dynamicTypeSize,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { NextProps } from "./props";

const NextDateWidget = (props: NextProps, environment: WidgetEnvironment) => {
  "widget";
  const fill = frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" });
  const family = environment.widgetFamily;
  const due = props && props.items ? props.items[0] : undefined;
  const open = widgetURL("studiumautopilot:/" + (due && due.route ? due.route : "/termine"));
  if (family === "accessoryInline" || family === "accessoryRectangular" || family === "accessoryCircular") {
    const clear = containerBackground("#00000000", "widget");
    const secondary = foregroundStyle({ type: "hierarchical", style: "secondary" });
    const lock = due;
    const empty = props && props.empty ? props.empty : "Noch keine Termine";
    if (family === "accessoryInline") {
      return <Text modifiers={[clear, open]}>{lock ? lock.inline : empty}</Text>;
    }
    if (family === "accessoryCircular") {
      return (
        <ZStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), clear, open]}>
          <AccessoryWidgetBackground />
          <VStack spacing={0} modifiers={[padding({ horizontal: 6 })]}>
            <Text
              modifiers={[font({ size: 11, weight: "semibold" }), secondary, lineLimit(1), minimumScaleFactor(0.6)]}
            >
              {lock ? lock.code : "Frist"}
            </Text>
            <Text
              modifiers={[
                font({ size: 22, weight: "semibold", design: "rounded" }),
                monospacedDigit(),
                lineLimit(1),
                minimumScaleFactor(0.5),
              ]}
            >
              {lock ? lock.dialValue : "–"}
            </Text>
            {lock && lock.dialUnit ? (
              <Text modifiers={[font({ size: 11 }), secondary, lineLimit(1), minimumScaleFactor(0.7)]}>
                {lock.dialUnit}
              </Text>
            ) : null}
          </VStack>
        </ZStack>
      );
    }
    return (
      <VStack
        alignment="leading"
        spacing={0}
        modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "leading" }), clear, open]}
      >
        <Text
          modifiers={[
            font({ size: lock && lock.headSize ? lock.headSize : 15, weight: "semibold" }),
            lineLimit(lock && lock.headLines ? lock.headLines : 1),
            minimumScaleFactor(0.85),
          ]}
        >
          {lock ? lock.head : "Nächste Frist"}
        </Text>
        <Text modifiers={[font({ size: 15 }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.7)]}>
          {lock ? lock.countdown : empty}
        </Text>
        {lock && lock.stamp ? (
          <Text modifiers={[font({ size: 13 }), monospacedDigit(), secondary, lineLimit(1), minimumScaleFactor(0.7)]}>
            {lock.stamp}
          </Text>
        ) : null}
      </VStack>
    );
  }
  if (!props || !props.colours) {
    return (
      <VStack
        modifiers={[
          frame({ maxWidth: Infinity, maxHeight: Infinity }),
          containerBackground({ type: "material", material: "regular" }, "widget"),
        ]}
      >
        <Text modifiers={[font({ size: 13 }), foregroundStyle({ type: "hierarchical", style: "secondary" })]}>
          Noch keine Termine
        </Text>
      </VStack>
    );
  }
  const c = environment.colorScheme === "dark" ? props.colours.dark : props.colours.light;
  const item = due;
  if (!item) {
    return (
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={
          props.outdated
            ? [fill, containerBackground(c.card, "widget")]
            : [fill, containerBackground(c.card, "widget"), open]
        }
      >
        <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(c.muted)]}>Nächste Frist</Text>
        <Spacer />
        <Text modifiers={[font({ size: 13 }), foregroundStyle(c.muted)]}>{props.outdated || props.empty}</Text>
      </VStack>
    );
  }
  const s = c.swatches[item.swatch] || c.swatches.deadline;
  return (
    <VStack alignment="leading" spacing={0} modifiers={[fill, containerBackground(s.fill, "widget"), open]}>
      <HStack spacing={6}>
        <Circle modifiers={[foregroundStyle(s.edge), frame({ width: 8, height: 8 })]} />
        <Text
          modifiers={[
            font({ size: 12, weight: "semibold" }),
            foregroundStyle(s.text),
            lineLimit(1),
            minimumScaleFactor(0.8),
          ]}
        >
          {item.label}
        </Text>
      </HStack>
      <Text
        modifiers={[
          font({ size: item.titleSize ? item.titleSize : 20, weight: "semibold" }),
          foregroundStyle(c.text),
          lineLimit(item.titleLines ? item.titleLines : 2),
          minimumScaleFactor(0.85),
          padding({ top: 6 }),
        ]}
      >
        {item.title}
      </Text>
      <Spacer minLength={0} />
      <Text
        modifiers={[
          font({ family: props.colours.displayFont, size: 26 }),
          dynamicTypeSize("large"),
          foregroundStyle(c.text),
          lineLimit(1),
          minimumScaleFactor(0.6),
        ]}
      >
        {item.day}
      </Text>
      <Text
        modifiers={[
          font({ size: 13 }),
          monospacedDigit(),
          foregroundStyle(c.muted),
          lineLimit(1),
          minimumScaleFactor(0.8),
        ]}
      >
        {item.meta}
      </Text>
      {item.note ? (
        <Text
          modifiers={[
            font({ size: 12, weight: "semibold" }),
            foregroundStyle(s.text),
            lineLimit(1),
            minimumScaleFactor(0.8),
            padding({ top: 2 }),
          ]}
        >
          {item.note}
        </Text>
      ) : null}
    </VStack>
  );
};

export default createWidget<NextProps>("NextDateWidget", NextDateWidget);
