import type { IsoDate, SourceChannel, SourceChannelKind } from "@studium-autopilot/core";
import type { SFSymbol } from "expo-symbols";
import { StyleSheet, View } from "react-native";
import { channelState, NOT_READ } from "./sourceText";
import { DISABLED_OPACITY, Icon, ICON, Txt, useTheme } from "../../ui";

const SYMBOL: Readonly<Record<Exclude<SourceChannelKind, "instagram">, SFSymbol>> = {
  web: "globe",
  newsletter: "newspaper",
  circular: "envelope",
};

/**
 * A channel's symbol in the app's line style. SF Symbols has no brand marks, so Instagram's glyph (rounded square, lens, flash
 * dot) is drawn here at the symbols' stroke and size; a camera symbol would read as "Fotos".
 */
export function ChannelIcon({ kind, size = 17, color }: { kind: SourceChannelKind; size?: number; color: string }) {
  if (kind !== "instagram") return <Icon name={SYMBOL[kind]} size={size} color={color} />;
  // SF Symbols draw inside about 85 % of their point size, at a stroke of about a twelfth of it.
  const side = Math.round(size * 0.84);
  const line = Math.max(1.3, size / 12);
  const lens = Math.round(side * 0.46);
  const dot = Math.max(1.6, side * 0.12);
  return (
    <View style={[styles.centre, { width: size, height: size }]}>
      <View
        style={[
          styles.centre,
          { width: side, height: side, borderRadius: side * 0.3, borderWidth: line, borderColor: color },
        ]}
      >
        <View style={{ width: lens, height: lens, borderRadius: lens / 2, borderWidth: line, borderColor: color }} />
        <View
          style={[
            styles.dot,
            {
              width: dot,
              height: dot,
              borderRadius: dot / 2,
              backgroundColor: color,
              top: side * 0.1,
              right: side * 0.1,
            },
          ]}
        />
      </View>
    </View>
  );
}

/** A group row's channels at a glance, each symbol as its state shows it (`channelState`); "Noch nicht gelesen" while the sync reads none. */
export function ChannelStrip({ channels, today }: { channels: readonly SourceChannel[]; today: IsoDate }) {
  const { colors } = useTheme();
  if (!channels.length) {
    return (
      <Txt variant="meta" tone="muted">
        {NOT_READ}
      </Txt>
    );
  }
  return (
    <View style={styles.strip}>
      {channels.map((channel) => {
        const state = channelState(channel, today);
        return (
          <View key={channel.kind} style={state.dim ? styles.dim : null}>
            <ChannelIcon kind={channel.kind} size={ICON.symbol} color={colors[state.tone]} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute" },
  strip: { flexDirection: "row", gap: 10, paddingTop: 2 },
  // As greyed rows are (`SettingRow`): planned, nothing comes from it yet.
  dim: { opacity: DISABLED_OPACITY },
});
