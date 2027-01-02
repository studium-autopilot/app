/**
 * Medium widget "Heute": today's sessions that haven't ended (module colour; the time with the room beside it; the module's name
 * and kind) next to the "Nächste Frist" tile. After the last session it shows the next teaching day. The app sets the room's form,
 * the name's and the tile's title for this device's widget, and how many rows its height holds how far apart (`fit.ts`, whose
 * numbers this layout draws with: change both together).
 * Runtime rules for the layout function: see `NextDateWidget.tsx`.
 */
import { HStack, Link, RoundedRectangle, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  background,
  containerBackground,
  dynamicTypeSize,
  font,
  foregroundStyle,
  frame,
  layoutPriority,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  padding,
  shapes,
  strikethrough,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { SessionRow, TodayProps } from "./props";

const TodayWidget = (props: TodayProps, environment: WidgetEnvironment) => {
  "widget";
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

  const sessionView = (row: SessionRow) => {
    const s = c.swatches[row.swatch] || c.swatches.n;
    // The time stays whole, the room beside it in the form the app chose for the room left; name and kind on their own line.
    const titleModifiers = [font({ size: 12 }), foregroundStyle(c.muted), lineLimit(1), minimumScaleFactor(0.85)];
    if (row.struck) titleModifiers.push(strikethrough({ isActive: true, pattern: "solid" }));
    return (
      <HStack key={row.key} spacing={8}>
        <RoundedRectangle cornerRadius={2} modifiers={[foregroundStyle(s.edge), frame({ width: 4, height: 30 })]} />
        <VStack alignment="leading" spacing={1}>
          <HStack spacing={6} alignment="firstTextBaseline">
            <Text
              modifiers={[
                font({ size: 13, weight: "semibold" }),
                monospacedDigit(),
                foregroundStyle(c.text),
                lineLimit(1),
                layoutPriority(1),
              ]}
            >
              {row.time}
            </Text>
            {row.detail ? (
              <Text
                modifiers={[
                  font({ size: 12 }),
                  foregroundStyle(row.flagged ? s.text : c.muted),
                  lineLimit(1),
                  minimumScaleFactor(0.85),
                ]}
              >
                {row.detail}
              </Text>
            ) : null}
          </HStack>
          <Text modifiers={titleModifiers}>{row.title}</Text>
        </VStack>
      </HStack>
    );
  };

  const deadline = props.deadline[0];
  const tile = deadline ? c.swatches[deadline.swatch] || c.swatches.deadline : c.swatches.quiet;
  const tileModifiers = [
    padding({ all: 10 }),
    frame({ width: 128, alignment: "leading" }),
    frame({ maxHeight: Infinity, alignment: "topLeading" }),
    background(tile.fill, shapes.roundedRectangle({ cornerRadius: 10 })),
  ];

  return (
    <HStack
      spacing={12}
      alignment="top"
      modifiers={[
        frame({ maxWidth: Infinity, maxHeight: Infinity }),
        containerBackground(c.card, "widget"),
        widgetURL("studiumautopilot://"),
      ]}
    >
      <VStack
        alignment="leading"
        spacing={props.rowGap ? props.rowGap : 6}
        modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: "topLeading" })]}
      >
        {/* "+ 2 weitere" beside the heading: under three rows it ran past a 158 pt high widget's foot. */}
        <HStack spacing={6} modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}>
          <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(c.muted)]}>{props.heading}</Text>
          <Spacer minLength={0} />
          {props.more ? (
            <Text modifiers={[font({ size: 12 }), foregroundStyle(c.muted), lineLimit(1)]}>{props.more}</Text>
          ) : null}
        </HStack>
        {props.sessions.length > 0 ? (
          props.sessions.map(sessionView)
        ) : (
          <Text modifiers={[font({ size: 13 }), foregroundStyle(c.muted), padding({ top: 4 })]}>{props.empty}</Text>
        )}
      </VStack>
      {deadline ? (
        <Link destination={"studiumautopilot:/" + (deadline.route ? deadline.route : "/")}>
          <VStack alignment="leading" spacing={2} modifiers={tileModifiers}>
            <Text
              modifiers={[
                font({ size: 12, weight: "semibold" }),
                foregroundStyle(tile.text),
                lineLimit(1),
                minimumScaleFactor(0.8),
              ]}
            >
              {deadline.label}
            </Text>
            <Text
              modifiers={[
                font({ size: deadline.titleSize ? deadline.titleSize : 15, weight: "semibold" }),
                foregroundStyle(c.text),
                lineLimit(deadline.titleLines ? deadline.titleLines : 2),
                minimumScaleFactor(0.85),
              ]}
            >
              {deadline.title}
            </Text>
            <Spacer minLength={0} />
            <Text
              modifiers={[
                font({ family: props.colours.displayFont, size: 20 }),
                dynamicTypeSize("large"),
                foregroundStyle(c.text),
                lineLimit(1),
                minimumScaleFactor(0.6),
              ]}
            >
              {deadline.day}
            </Text>
            <Text
              modifiers={[
                font({ size: 12 }),
                monospacedDigit(),
                foregroundStyle(c.muted),
                lineLimit(1),
                minimumScaleFactor(0.7),
              ]}
            >
              {deadline.meta}
            </Text>
            {deadline.note ? (
              <Text
                modifiers={[
                  font({ size: 12, weight: "semibold" }),
                  foregroundStyle(tile.text),
                  lineLimit(1),
                  minimumScaleFactor(0.7),
                ]}
              >
                {deadline.note}
              </Text>
            ) : null}
          </VStack>
        </Link>
      ) : props.noDeadline ? (
        <VStack alignment="leading" spacing={2} modifiers={tileModifiers}>
          <Text modifiers={[font({ size: 12, weight: "semibold" }), foregroundStyle(c.muted)]}>Nächste Frist</Text>
          <Spacer />
          <Text modifiers={[font({ size: 12 }), foregroundStyle(c.muted)]}>{props.noDeadline}</Text>
        </VStack>
      ) : null}
    </HStack>
  );
};

export default createWidget<TodayProps>("TodayWidget", TodayWidget);
