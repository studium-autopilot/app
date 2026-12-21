import type { EventTopic } from "@studium-autopilot/core";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, CompactRow, Footnote, RowGroup, Sheet, SwitchRow } from "../../ui";
import { deviceWord } from "../settings/deviceWord";
import { GroupRows } from "../settings/GroupRows";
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
  const interests = useSnapshotSelector((s) => s.interests);
  const actions = useActions();
  return (
    <RowGroup label="Themen">
      {TOPICS.map((topic) => (
        <SwitchRow
          key={topic}
          title={TOPIC_LABEL[topic]}
          value={!interests.hiddenTopics.has(topic)}
          onChange={(shown) => void actions.study.hideTopic(topic, !shown)}
        />
      ))}
    </RowGroup>
  );
}

/**
 * Which optional dates the student sees: topics to hide and the groups to follow. Stored at once, and it applies everywhere
 * dates show (Termine, Heute, reminders, widgets), so it says so.
 */
export function TopicSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const interests = useSnapshotSelector((s) => s.interests);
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
    <Sheet visible={visible} title="Themen und Gruppen" onClose={onClose} onDismissed={opened}>
      <TopicSwitches />
      {/* A group is followed with its circle, as in Quellen: one control for one choice in both places. */}
      {interests.groups.length ? (
        <GroupRows
          groups={interests.groups}
          followed={interests.followedGroups}
          onFollow={(id, follows) => void actions.study.followGroup(id, follows)}
        />
      ) : null}
      <Footnote>
        {topicNote(deviceWord(), interests.hasDepartmentGroups || (!interests.groups.length && interests.inDepartment))}
      </Footnote>
      {/* Philip's decision on 15: subtle, but where sources are chosen. Chunk 11's Quellen screen and request sheet. */}
      <RowGroup>
        <CompactRow title="Quellen" onPress={() => open("/quellen")} />
      </RowGroup>
      {offersSuggestions(desktopScreens()) ? (
        <View style={styles.start}>
          <Button
            label="Quelle fehlt?"
            icon="plus.bubble"
            variant="quiet"
            small
            onPress={() => open({ pathname: "/wunsch", params: { kind: "source" } })}
          />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  start: { alignItems: "flex-start" },
});
