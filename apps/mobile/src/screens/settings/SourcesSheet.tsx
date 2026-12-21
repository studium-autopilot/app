import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, EmptyState, Footnote, SheetScreen, SPACE } from "../../ui";
import { TopicSwitches } from "../dates/TopicSheet";
import { deviceWord } from "./deviceWord";
import { GroupRows } from "./GroupRows";
import { groupNote, topicNote } from "./sourceText";
import { offersSuggestions } from "./suggestionText";

/**
 * Quellen und Interessen (Philip's decisions in `App Quellen`), all of it in sight (Philip, 18.11.: "already folded out … otherwise
 * no one sees it"): the topics, a switch each, then the groups of `quellen.json` to follow under their kind, each with the symbols
 * of the channels the university sync reads (`GroupRows`); "Quelle fehlt?" asks for one more. Dates of a group the student doesn't
 * follow stay out of Termine and Heute. Einstellungen' page and the sheet from the calendar's filter.
 */
export function SourcesContent() {
  const interests = useSnapshotSelector((s) => s.interests);
  const actions = useActions();
  return (
    <>
      <TopicSwitches />
      <Footnote>
        {topicNote(deviceWord(), interests.hasDepartmentGroups || (!interests.groups.length && interests.inDepartment))}
      </Footnote>
      {interests.groups.length ? (
        <>
          <GroupRows
            groups={interests.groups}
            followed={interests.followedGroups}
            onFollow={(id, follows) => void actions.study.followGroup(id, follows)}
          />
          <Footnote>{groupNote(desktopScreens())}</Footnote>
        </>
      ) : (
        <EmptyState
          text="Die Gruppen kommen mit den zentralen Daten."
          action={{ label: "Aktualisieren", onPress: () => void actions.account.refresh("central") }}
        />
      )}
      {offersSuggestions(desktopScreens()) ? (
        <View style={styles.start}>
          <Button
            label="Quelle fehlt?"
            icon="plus.bubble"
            variant="quiet"
            small
            onPress={() => router.push({ pathname: "/wunsch", params: { kind: "source" } })}
          />
        </View>
      ) : null}
    </>
  );
}

/** The `/quellen` sheet: Quellen und Interessen over the calendar that links to it. */
export function SourcesSheet() {
  return (
    <SheetScreen title="Quellen und Interessen" gap={SPACE.l}>
      <SourcesContent />
    </SheetScreen>
  );
}

const styles = StyleSheet.create({
  start: { alignItems: "flex-start" },
});
