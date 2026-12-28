import { router } from "expo-router";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { useNow } from "../model/useNow";
import { assistantState } from "./assistantText";
import { notionTopicState } from "./notionText";
import { chosenRowWarn } from "./chosenRowInk";
import {
  Footnote,
  Icon,
  ICON,
  LINE_GAP,
  RADIUS,
  RowGroup,
  SettingSymbol,
  SPACE,
  TAP,
  Txt,
  useLayout,
  useTheme,
} from "../../ui";
import { TOPIC_GROUPS, topicHref, topicState, TOPICS, type Topic, type TopicId } from "./topics";

/** Shown under the list, where Einstellungen always ended. */
const NOT_OFFICIAL = "Kein offizielles Angebot der Universität Tübingen.";

/** What "Deine Angaben" holds, under the student's name, as iOS says "Apple Account, iCloud and more" under the owner's. */
const PROFILE_LINE = "Studiengang, Studienbeginn und Zielnote";

/** The monogram's disc at the default text size. */
const MONOGRAM = 44;

/** Where the list sits: in cards that open each topic (iPhone), or in the sidebar beside the chosen topic (iPad). */
type Place = { kind: "list" } | { kind: "sidebar"; selected: TopicId; onSelect: (id: TopicId) => void };

function useTopicPress(place: Place) {
  return (id: TopicId) => (place.kind === "sidebar" ? place.onSelect(id) : router.push(topicHref(id)));
}

/**
 * A topic as iOS's Settings lists it: its symbol in the round disc its own page's rows have, its name, a state only where it
 * tells something (`topicState`), and a chevron in the iPhone's list. In the sidebar the chosen one stands on `accentSoft` with
 * the selected rows' accent edge and its name in the accent, as the app's sidebar marks the open page. At the accessibility sizes the state goes
 * under the name.
 */
function TopicRow({ topic, place, onPress }: { topic: Topic; place: Place; onPress: () => void }) {
  const theme = useTheme();
  const { colors } = theme;
  const { largeText, pad } = useLayout();
  const { loginState, notifications, centralState, interests, connector, notion } = useSnapshotSelector(
    (s) => ({
      loginState: s.connections.uniLogin.state,
      notifications: s.connections.notifications,
      centralState: s.connections.central.state,
      interests: s.interests,
      connector: s.connector,
      notion: s.notion,
    }),
    shallowEqual,
  );
  const { ms } = useNow();
  const followedGroups = interests.groups.filter((group) => interests.followedGroups.has(group.id)).length;
  const assistant = assistantState(connector, ms);
  const state = topicState(topic.id, {
    login: loginState,
    notifications,
    central: centralState,
    followedGroups,
    assistant,
    notion: notionTopicState(notion),
    desktop: desktopScreens(),
  });
  const selected = place.kind === "sidebar" && place.selected === topic.id;
  const stateView = state ? (
    <Txt
      variant="body"
      tone={state.tone === "accent" ? "accentText" : state.tone === "warn" ? "warn" : "muted"}
      // On the chosen row's tint the amber word is drawn darker, as on a tinted tile (≥ 4.5:1).
      style={selected && state.tone === "warn" ? { color: chosenRowWarn(theme.ink, colors) } : null}
    >
      {state.text}
    </Txt>
  ) : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={place.kind === "sidebar" ? { selected } : undefined}
      style={({ pressed }) => [
        styles.row,
        { paddingHorizontal: place.kind === "sidebar" ? SPACE.m : pad },
        place.kind === "sidebar" ? styles.sidebarRow : null,
        selected ? { backgroundColor: colors.accentSoft } : pressed ? { backgroundColor: colors.surface2 } : null,
      ]}
    >
      {selected ? <View style={[styles.edge, { backgroundColor: colors.accentText }]} /> : null}
      <SettingSymbol name={topic.symbol} tone={selected ? "accent" : state?.tone === "warn" ? "warn" : "muted"} />
      <View style={styles.name}>
        <Txt variant={selected ? "rowTitle" : "title500"} tone={selected ? "accentText" : "text"}>
          {topic.title}
        </Txt>
        {largeText ? stateView : null}
      </View>
      {largeText ? null : stateView}
      {place.kind === "list" ? (
        <Icon name="chevron.right" size={ICON.chevron} color={colors.faint} weight="semibold" />
      ) : null}
    </Pressable>
  );
}

/**
 * "Deine Angaben" leads the list as the owner leads iOS's Settings: a monogram of the Vorname in the serif (a person without
 * one), the name or the topic's own, and what the topic holds under it.
 */
function ProfileRow({ place, onPress }: { place: Place; onPress: () => void }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const { fontScale } = useWindowDimensions();
  const name = useSnapshotSelector((s) => s.study.profile.firstName);
  const selected = place.kind === "sidebar" && place.selected === "angaben";
  const disc = Math.round(MONOGRAM * Math.min(Math.max(fontScale, 1), 1.5));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name ? `Deine Angaben, ${name}, ${PROFILE_LINE}` : `Deine Angaben, ${PROFILE_LINE}`}
      accessibilityState={place.kind === "sidebar" ? { selected } : undefined}
      style={({ pressed }) => [
        styles.profile,
        { paddingHorizontal: place.kind === "sidebar" ? SPACE.m : pad },
        place.kind === "sidebar" ? styles.sidebarRow : null,
        selected ? { backgroundColor: colors.accentSoft } : pressed ? { backgroundColor: colors.surface2 } : null,
      ]}
    >
      {selected ? <View style={[styles.edge, { backgroundColor: colors.accentText }]} /> : null}
      <View
        style={[
          styles.monogram,
          { width: disc, height: disc, borderRadius: disc / 2, backgroundColor: colors.surface2 },
        ]}
      >
        {name ? (
          <Txt variant="area" hyphens={false}>
            {name.slice(0, 1).toUpperCase()}
          </Txt>
        ) : (
          <Icon name={byId("angaben")?.symbol ?? "person"} size={ICON.bar} color={colors.muted} />
        )}
      </View>
      <View style={styles.name}>
        <Txt variant="rowTitle" tone={selected ? "accentText" : "text"}>
          {name ?? "Deine Angaben"}
        </Txt>
        <Txt variant="meta" tone="muted">
          {PROFILE_LINE}
        </Txt>
      </View>
      {place.kind === "list" ? (
        <Icon name="chevron.right" size={ICON.chevron} color={colors.faint} weight="semibold" />
      ) : null}
    </Pressable>
  );
}

const byId = (id: TopicId) => TOPICS.find((topic) => topic.id === id);

/** The iPhone's Einstellungen: "Deine Angaben" in a card of its own, then the groups under their labels; each row opens its page. */
export function TopicList() {
  const place: Place = { kind: "list" };
  const press = useTopicPress(place);
  return (
    <>
      <RowGroup>
        <ProfileRow place={place} onPress={() => press("angaben")} />
      </RowGroup>
      {TOPIC_GROUPS.map((group) => (
        <RowGroup key={group.label} label={group.label}>
          {group.topics.map((id) => {
            const topic = byId(id);
            return topic ? <TopicRow key={id} topic={topic} place={place} onPress={() => press(id)} /> : null;
          })}
        </RowGroup>
      ))}
      <Footnote>{NOT_OFFICIAL}</Footnote>
    </>
  );
}

/**
 * The iPad's sidebar: the same list in one panel at the page's left, as iPadOS's Settings has it, from the top of the chosen
 * topic down to the bottom margin; the chosen topic is marked, a tap shows another beside it. The note that the app is no
 * official offer of the university closes it.
 */
export function TopicSidebar({
  selected,
  onSelect,
  width,
}: {
  selected: TopicId;
  onSelect: (id: TopicId) => void;
  width: number;
}) {
  const { colors } = useTheme();
  const place: Place = { kind: "sidebar", selected, onSelect };
  return (
    <View style={[styles.panel, { width, backgroundColor: colors.card, borderColor: colors.frame }]}>
      <ProfileRow place={place} onPress={() => onSelect("angaben")} />
      {TOPIC_GROUPS.map((group) => (
        <View key={group.label} style={styles.group}>
          <Txt variant="caps" tone="muted" style={styles.label}>
            {group.label}
          </Txt>
          {group.topics.map((id) => {
            const topic = byId(id);
            return topic ? <TopicRow key={id} topic={topic} place={place} onPress={() => onSelect(id)} /> : null;
          })}
        </View>
      ))}
      <View style={styles.foot}>
        <Txt variant="small" tone="muted">
          {NOT_OFFICIAL}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP, paddingVertical: SPACE.xs },
  sidebarRow: { borderRadius: RADIUS.control, overflow: "hidden" },
  edge: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },
  name: { flex: 1, minWidth: 0, gap: LINE_GAP },
  profile: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: 64, paddingVertical: SPACE.s },
  monogram: { alignItems: "center", justifyContent: "center" },
  panel: { borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, padding: SPACE.s, gap: SPACE.xs },
  group: { gap: SPACE.xs, paddingTop: SPACE.s },
  // The label starts where the rows' symbols do.
  label: { paddingHorizontal: SPACE.m, paddingBottom: SPACE.xs },
  foot: { marginTop: "auto", paddingTop: SPACE.l, paddingHorizontal: SPACE.m, paddingBottom: SPACE.s },
});
