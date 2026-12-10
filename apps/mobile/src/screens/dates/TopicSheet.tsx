import type { EventTopic } from "@studium-autopilot/core";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { CompactRow } from "../../ui/CompactRow";
import { RowGroup } from "../../ui/RowGroup";
import { Sheet } from "../../ui/Sheet";
import { SwitchRow } from "../../ui/SwitchRow";
import { Txt } from "../../ui/Text";
import { deviceWord } from "../settings/deviceWord";
import { topicNote } from "../settings/sourceText";
import { offersSuggestions } from "../settings/suggestionText";

/** Every topic but `required`: deadlines, exams and semester dates always show. */
const TOPIC_LABEL: Readonly<Record<Exclude<EventTopic, "required">, string>> = {
  courses: "Kurse & Sprachen",
  career: "Karriere",
  scholarshipsAbroad: "Stipendien & Ausland",
  initiatives: "Initiativen",
  leisure: "Sport & Freizeit",
  engagement: "Engagement",
  studies: "Studien",
  ilias: "Aus ILIAS",
};
const TOPICS = Object.keys(TOPIC_LABEL) as (keyof typeof TOPIC_LABEL)[];

/** The optional topics, a switch each, on while the topic shows: this sheet and Einstellungen › Quellen und Interessen. */
export function TopicSwitches() {
  const { interests } = useSnapshot();
  const actions = useActions();
  return (
    <RowGroup label="Themen">
      {TOPICS.map((topic) => (
        <SwitchRow key={topic} title={TOPIC_LABEL[topic]} value={!interests.hiddenTopics.has(topic)} onChange={(shown) => void actions.hideTopic(topic, !shown)} />
      ))}
    </RowGroup>
  );
}

/**
 * Which optional dates the student sees: topics to hide and, with `groups`, the groups to follow. Stored at once, and it applies
 * everywhere dates show (Termine, Heute, reminders, widgets), so it says so.
 */
export function TopicSheet({ visible, onClose, groups = false }: { visible: boolean; onClose: () => void; groups?: boolean }) {
  const { interests } = useSnapshot();
  const actions = useActions();
  // A route opened from here waits until the sheet has gone.
  const [next, setNext] = useState<Href | null>(null);
  const open = (href: Href) => {
    setNext(href);
    onClose();
  };
  const opened = () => {
    if (next) router.push(next);
    setNext(null);
  };
  return (
    <Sheet visible={visible} title={groups ? "Themen und Gruppen" : "Themen"} onClose={onClose} onDismissed={opened}>
      <TopicSwitches />
      {groups && interests.groups.length ? (
        <RowGroup label="Gruppen, denen du folgst">
          {interests.groups.map((group) => (
            <SwitchRow
              key={group.id}
              title={group.name}
              value={interests.followedGroups.has(group.id)}
              onChange={(follows) => void actions.followGroup(group.id, follows)}
            />
          ))}
        </RowGroup>
      ) : null}
      <Txt variant="meta" tone="muted">
        {topicNote(deviceWord(), interests.inDepartment)}
      </Txt>
      {groups ? (
        // Philip's decision on 15: subtle, but where sources are chosen. Chunk 11's Quellen screen and request sheet.
        <>
          <RowGroup>
            <CompactRow title="Quellen" onPress={() => open("/quellen")} />
          </RowGroup>
          {offersSuggestions(desktopScreens()) ? (
            <View style={styles.start}>
              <Button label="Quelle fehlt?" icon="plus.bubble" variant="quiet" small onPress={() => open({ pathname: "/wunsch", params: { kind: "source" } })} />
            </View>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  start: { alignItems: "flex-start" },
});
