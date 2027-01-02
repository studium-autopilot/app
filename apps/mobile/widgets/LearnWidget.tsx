/**
 * Widget "Lernen": today's open study time from the Lernplan and the cards due, as Heute's Lernen tile says it. Small on the home
 * screen on the card colour with the learning colour's dot; on the lock screen in one colour: the cards due in a dial (round),
 * "25 Min. · 16 Karten" (rectangular) or one line above the clock (inline). Runtime rules for the layout function: see
 * `NextDateWidget.tsx`.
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
import type { LearnProps } from "./props";

const LearnWidget = (props: LearnProps, environment: WidgetEnvironment) => {
  "widget";
  const family = environment.widgetFamily;
  const ready = !!(props && props.colours);
  const open = widgetURL("studiumautopilot:/" + (ready && props.route ? props.route : "/lernplan"));
  if (family === "accessoryInline" || family === "accessoryRectangular" || family === "accessoryCircular") {
    const clear = containerBackground("#00000000", "widget");
    const secondary = foregroundStyle({ type: "hierarchical", style: "secondary" });
    if (family === "accessoryInline") {
      return <Text modifiers={[clear, open]}>{ready ? props.inline || "Lernen: " + props.line : "Lernen"}</Text>;
    }
    if (family === "accessoryCircular") {
      return (
        <ZStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), clear, open]}>
          <AccessoryWidgetBackground />
          <VStack spacing={0} modifiers={[padding({ horizontal: 6 })]}>
            <Text
              modifiers={[
                font({ size: 24, weight: "semibold", design: "rounded" }),
                monospacedDigit(),
                lineLimit(1),
                minimumScaleFactor(0.5),
              ]}
            >
              {ready ? props.count : "–"}
            </Text>
            <Text modifiers={[font({ size: 11 }), secondary, lineLimit(1), minimumScaleFactor(0.7)]}>
              {ready && props.count === "1" ? "Karte" : "Karten"}
            </Text>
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
        <Text modifiers={[font({ size: 15, weight: "semibold" })]}>Lernen</Text>
        <Text modifiers={[font({ size: 15 }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.7)]}>
          {ready ? props.line : "Noch nichts geplant"}
        </Text>
        {ready && props.progress ? (
          <Text modifiers={[font({ size: 13 }), secondary, lineLimit(1), minimumScaleFactor(0.7)]}>
            {props.progress}
          </Text>
        ) : null}
      </VStack>
    );
  }
  if (!ready) {
    return (
      <VStack
        modifiers={[
          frame({ maxWidth: Infinity, maxHeight: Infinity }),
          containerBackground({ type: "material", material: "regular" }, "widget"),
        ]}
      >
        <Text modifiers={[font({ size: 13 }), foregroundStyle({ type: "hierarchical", style: "secondary" })]}>
          Noch nichts geplant
        </Text>
      </VStack>
    );
  }
  const c = environment.colorScheme === "dark" ? props.colours.dark : props.colours.light;
  if (props.outdated) {
    return (
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[
          frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" }),
          containerBackground(c.card, "widget"),
        ]}
      >
        <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(c.muted)]}>Lernen</Text>
        <Spacer />
        <Text modifiers={[font({ size: 13 }), foregroundStyle(c.muted)]}>{props.outdated}</Text>
      </VStack>
    );
  }
  return (
    <VStack
      alignment="leading"
      spacing={0}
      modifiers={[
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" }),
        containerBackground(c.card, "widget"),
        open,
      ]}
    >
      <HStack spacing={6}>
        <Circle modifiers={[foregroundStyle(c.learning), frame({ width: 8, height: 8 })]} />
        <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(c.learning)]}>Lernen</Text>
      </HStack>
      <Spacer />
      <Text
        modifiers={[
          font({ family: props.colours.displayFont, size: 26 }),
          dynamicTypeSize("large"),
          foregroundStyle(c.text),
          lineLimit(1),
          minimumScaleFactor(0.6),
        ]}
      >
        {props.value}
      </Text>
      {props.cards ? (
        <Text
          modifiers={[
            font({ size: 13, weight: "semibold" }),
            monospacedDigit(),
            foregroundStyle(c.text),
            lineLimit(1),
            minimumScaleFactor(0.8),
          ]}
        >
          {props.cards}
        </Text>
      ) : null}
      {props.progress ? (
        <Text
          modifiers={[
            font({ size: 12 }),
            foregroundStyle(c.muted),
            lineLimit(1),
            minimumScaleFactor(0.8),
            padding({ top: 2 }),
          ]}
        >
          {props.progress}
        </Text>
      ) : null}
    </VStack>
  );
};

export default createWidget<LearnProps>("LearnWidget", LearnWidget);
