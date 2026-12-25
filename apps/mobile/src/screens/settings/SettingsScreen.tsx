import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { AreaHead, Screen, useLayout, useScreenRest } from "../../ui";
import { BarTrial } from "../shell/BarTrial";
import { FirstStartTrialRow } from "../shell/FirstStartTrialRow";
import { LookTrial } from "../shell/LookTrial";
import { ListedPages } from "../shell/ListedPages";
import { useListedPages } from "../shell/navShell";
import { TopicContent } from "./TopicContent";
import { TopicList, TopicSidebar } from "./TopicList";
import { settingsView, sidebarWidth, type Topic } from "./topics";

/**
 * Einstellungen as iOS's Settings (Philip, 18.11.: "grouped by topic and easily understandable. Same layout as Apple Settings"):
 * a list of topics, and each topic a page of grouped rows. On an iPad the list stands as a sidebar beside the chosen topic's page;
 * on an iPhone each row opens its page (`/einstellungen/<topic>`), which goes back to the list. With a
 * phone's five tabs the pages without one stand on top of the list, which then has the bar's name for it ("Mehr").
 */
export function SettingsScreen() {
  return <Settings topicRoute={false} />;
}

/** A topic's own route (`/einstellungen/<topic>`): its page on an iPhone, the sidebar with it chosen on an iPad. */
export function SettingsTopicScreen() {
  return <Settings topicRoute />;
}

function Settings({ topicRoute }: { topicRoute: boolean }) {
  const { thema } = useLocalSearchParams<{ thema?: string }>();
  const { regular } = useLayout();
  const listed = useListedPages();
  // With the five tabs always the list, on a phone on its side too: Postfach and Mensa would be missing beside a topic.
  const view = settingsView(regular && !listed, thema, topicRoute);
  if (view.kind === "split") return <SettingsSplit topic={view.topic} topicRoute={topicRoute} />;
  if (view.kind === "list") {
    return (
      <Screen head={{ title: listed?.title ?? "Einstellungen" }}>
        <BarTrial />
        <LookTrial />
        <FirstStartTrialRow />
        <ListedPages />
        <TopicList />
      </Screen>
    );
  }
  // An iPad's choice that a narrower window shows alone goes back to the list in place; a topic's own route through the history.
  const back = view.back === "list" ? () => router.setParams({ thema: undefined }) : undefined;
  return (
    <Screen head={{ title: view.topic.title, back: true, onBack: back }}>
      <TopicContent id={view.topic.id} />
    </Screen>
  );
}

/**
 * The iPad's page: the head, then the sidebar and the chosen topic beside it, its name as the area's head. The sidebar runs down
 * to the bottom margin at rest. A tap in the sidebar shows another topic in place, without a step in the history.
 */
function SettingsSplit({ topic, topicRoute }: { topic: Topic; topicRoute: boolean }) {
  const { gap, width, largeText } = useLayout();
  const rest = useScreenRest(true);
  return (
    // A topic's own route shows this same page, only with that topic chosen: nothing to go back to.
    <Screen head={{ title: "Einstellungen", back: topicRoute ? false : undefined }}>
      <BarTrial />
      <LookTrial />
      <FirstStartTrialRow />
      <View onLayout={rest.measure} style={[styles.split, { gap, minHeight: rest.value ?? undefined }]}>
        <TopicSidebar
          selected={topic.id}
          onSelect={(id) => router.setParams({ thema: id })}
          width={sidebarWidth(width, largeText)}
        />
        <View style={[styles.pane, { gap }]}>
          <AreaHead>{topic.title}</AreaHead>
          <TopicContent id={topic.id} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  split: { flexDirection: "row", alignItems: "stretch" },
  pane: { flex: 1, minWidth: 0 },
});
