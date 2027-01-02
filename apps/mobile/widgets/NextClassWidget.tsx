/**
 * Lock-screen widget "Nächste Veranstaltung": the session running now or the next one, with its room. In one colour, as iOS
 * draws the lock screen: code and kind, when, room (rectangular); code, start and day (round); or one line above the clock
 * (inline). Runtime rules for the layout function: see `NextDateWidget.tsx`.
 */
import { AccessoryWidgetBackground, Text, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { ClassProps } from "./props";

const NextClassWidget = (props: ClassProps, environment: WidgetEnvironment) => {
  "widget";
  const family = environment.widgetFamily;
  const clear = containerBackground("#00000000", "widget");
  const secondary = foregroundStyle({ type: "hierarchical", style: "secondary" });
  const item = props && props.items ? props.items[0] : undefined;
  const empty = props && props.empty ? props.empty : "Noch kein Stundenplan";
  const outdated = props && props.outdated;
  if (family === "accessoryInline") {
    return <Text modifiers={[clear]}>{item ? item.inline : empty}</Text>;
  }
  if (family === "accessoryCircular") {
    return (
      <ZStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), clear]}>
        <AccessoryWidgetBackground />
        <VStack spacing={0} modifiers={[padding({ horizontal: 6 })]}>
          <Text modifiers={[font({ size: 11, weight: "semibold" }), secondary, lineLimit(1), minimumScaleFactor(0.6)]}>
            {item ? item.code : outdated ? "App" : "–"}
          </Text>
          <Text
            modifiers={[
              font({ size: 19, weight: "semibold", design: "rounded" }),
              monospacedDigit(),
              lineLimit(1),
              minimumScaleFactor(0.5),
            ]}
          >
            {item ? item.start : outdated ? "öffnen" : "–"}
          </Text>
          <Text modifiers={[font({ size: 11 }), secondary, lineLimit(1), minimumScaleFactor(0.7)]}>
            {item ? item.day : ""}
          </Text>
        </VStack>
      </ZStack>
    );
  }
  const room = item ? (item.changed ? (item.room ? item.room + " · geändert" : "geändert") : item.room) : "";
  return (
    <VStack
      alignment="leading"
      spacing={0}
      modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "leading" }), clear]}
    >
      <Text modifiers={[font({ size: 15, weight: "semibold" }), lineLimit(1), minimumScaleFactor(0.7)]}>
        {item ? item.title : "Nächste Veranstaltung"}
      </Text>
      <Text modifiers={[font({ size: 15 }), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.7)]}>
        {item ? item.when : empty}
      </Text>
      {room ? (
        <Text modifiers={[font({ size: 13 }), secondary, lineLimit(1), minimumScaleFactor(0.7)]}>{room}</Text>
      ) : null}
    </VStack>
  );
};

export default createWidget<ClassProps>("NextClassWidget", NextClassWidget);
