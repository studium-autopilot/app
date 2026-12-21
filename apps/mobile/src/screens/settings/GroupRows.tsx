import {
  GROUP_LINK_DOMAINS,
  isAllowedLink,
  type IsoDate,
  type SourceChannel,
  type SourceGroup,
  type SourceWebsite,
} from "@studium-autopilot/core";
import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { DISABLED_OPACITY, Icon, ICON, RADIUS, Row, RowGroup, SPACE, SYMBOL_DISC, useTheme } from "../../ui";
import { useNow } from "../model/useNow";
import { ChannelIcon, ChannelStrip } from "./ChannelIcon";
import {
  CHANNEL_KIND_LABEL,
  channelsSpoken,
  channelState,
  GROUP_KIND_LABEL,
  groupsByKind,
  websiteHostLine,
  websiteSpoken,
} from "./sourceText";

/**
 * The groups to follow, under their kind (as in the onboarding's step), each with its channels' symbols. The circle follows a
 * group; a tap on the row folds out under it what the sync reads of it, a row per channel (Philip, 18.11.: "fold out when
 * tapping on it, not when choosing it"), then the group's websites, each opening in the browser (Philip, 20.11.: "website link
 * needed maybe several", D97). The export checks every website the day it publishes the file.
 */
export function GroupRows({
  groups,
  followed,
  onFollow,
}: {
  groups: readonly SourceGroup[];
  followed: ReadonlySet<string>;
  onFollow: (id: string, follows: boolean) => void;
}) {
  const { today } = useNow();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const fold = (id: string) =>
    setOpen((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <>
      {groupsByKind(groups).map(({ kind, groups: ofKind }) => (
        <RowGroup key={kind} label={GROUP_KIND_LABEL[kind]}>
          {ofKind.flatMap((group) => {
            const on = followed.has(group.id);
            const expanded = open.has(group.id);
            const row = (
              <Row
                key={group.id}
                title={group.name}
                below={<ChannelStrip channels={group.channels} today={today} />}
                accessibilityLabel={`${group.name}, ${channelsSpoken(group.channels)}`}
                expanded={expanded}
                onPress={() => fold(group.id)}
                end={{
                  kind: "select",
                  checked: on,
                  onToggle: () => onFollow(group.id, !on),
                  label: `${group.name} folgen`,
                }}
              />
            );
            if (!expanded) return [row];
            const read = group.channels.length
              ? group.channels.map((channel) => (
                  <ChannelRow key={`${group.id}:${channel.kind}`} channel={channel} today={today} />
                ))
              : // In the channels' column, so the websites under it start where it does.
                [
                  <Row
                    key={`${group.id}:none`}
                    title="Der Abgleich liest diese Gruppe noch nicht."
                    leading={<View style={[styles.indent, styles.slot]} />}
                    dimmed
                  />,
                ];
            // A group stored by a reader before websites has none until the next refresh reads the file again.
            const websites = (group.websites ?? []).map((website) => (
              <WebsiteRow key={`${group.id}:${website.url}`} website={website} />
            ));
            return [row, ...read, ...websites];
          })}
        </RowGroup>
      ))}
    </>
  );
}

/** One channel of a folded-out group, indented under it: its symbol on its state's tint, its name and its state. */
function ChannelRow({ channel, today }: { channel: SourceChannel; today: IsoDate }) {
  const theme = useTheme();
  const state = channelState(channel, today);
  const colour = theme.colors[state.tone];
  return (
    <Row
      title={CHANNEL_KIND_LABEL[channel.kind]}
      meta={state.text}
      metaTone={state.tone}
      leading={
        <View
          style={[
            styles.indent,
            styles.disc,
            { backgroundColor: theme.tint(colour, "soft", theme.colors.card) },
            state.dim ? styles.dim : null,
          ]}
        >
          <ChannelIcon kind={channel.kind} size={ICON.symbol} color={colour} />
        </View>
      }
      inline
    />
  );
}

/**
 * One website of a folded-out group, under its channels and in their column: Safari's symbol as every row that opens a page has
 * it, what the page is ("Startseite") and where ("ffwtuebingen.de"), so the student sees where the tap leads before it leaves.
 */
function WebsiteRow({ website }: { website: SourceWebsite }) {
  const theme = useTheme();
  const { colors } = theme;
  return (
    <Row
      title={website.title}
      meta={websiteHostLine(website.url)}
      leading={
        <View style={[styles.indent, styles.disc, { backgroundColor: theme.tint(colors.muted, "soft", colors.card) }]}>
          <Icon name="safari" size={ICON.symbol} color={colors.muted} />
        </View>
      }
      end={{ kind: "chevron" }}
      onPress={() => openGroupWebsite(website.url)}
      accessibilityLabel={websiteSpoken(website)}
      inline
    />
  );
}

/** Opens only on the hosts `quellen.json` may name: stored groups aren't checked again when the app loads them. */
function openGroupWebsite(url: string): void {
  if (isAllowedLink(url, GROUP_LINK_DOMAINS)) void Linking.openURL(url);
}

const styles = StyleSheet.create({
  indent: { marginLeft: SPACE.l },
  slot: { width: SYMBOL_DISC },
  disc: {
    width: SYMBOL_DISC,
    height: SYMBOL_DISC,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  dim: { opacity: DISABLED_OPACITY },
});
