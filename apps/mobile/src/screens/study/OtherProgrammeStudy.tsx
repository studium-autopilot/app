import { router } from "expo-router";
import { useMemo } from "react";
import { desktopScreens } from "../../native/desktopPlatform";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { loginLock } from "../../runtime/loginLock";
import { Button, EmptyState, LockCard, NoticeLine, RowGroup, Screen, Section } from "../../ui";
import { FolderEntryRow } from "../documents/EntryRows";
import { folderTitle, otherIliasCourses } from "../documents/folderText";
import { openFolder } from "../documents/openFolder";
import { useNow } from "../model/useNow";
import { useRefresh } from "../model/useRefresh";
import { otherProgrammeLine } from "../settings/programmeText";
import { offersSuggestions } from "../settings/suggestionText";
import { VpnNotice } from "../shared/VpnNotice";

/**
 * Studium for a programme the app doesn't have yet ("Mein Studiengang fehlt", Philip, 05.12.): no Studienverlauf, grade or
 * Teile, which only its regulations could fill, but what works without them, the student's courses and groups in ILIAS, each
 * opening its folder as on the full page. Above them the line that says what is missing, with "Studiengang ändern" for the day
 * an update brings the programme. The search stays (the documents' text).
 */
export function OtherProgrammeStudy() {
  const { documents, uniLogin, settings } = useSnapshotSelector(
    (s) => ({ documents: s.documents, uniLogin: s.connections.uniLogin, settings: s.settings }),
    shallowEqual,
  );
  const pull = useRefresh("documents", true);
  const { today } = useNow();
  const courses = useMemo(() => otherIliasCourses(documents.modules, new Set()), [documents.modules]);
  const lock = loginLock(uniLogin);
  return (
    <Screen
      keyboard
      {...pull}
      head={{
        title: "Studium",
        actions: [{ icon: "magnifyingglass", label: "Suchen", onPress: () => router.push("/studium/suche") }],
      }}
    >
      <Section sections>
        <VpnNotice />
        <NoticeLine text={otherProgrammeLine(settings.programmeRequest, offersSuggestions(desktopScreens()))}>
          <Button
            label="Studiengang ändern"
            icon="graduationcap"
            variant="quiet"
            small
            onPress={() => router.push("/studiengang")}
          />
        </NoticeLine>
        {lock ? (
          <LockCard
            lock={lock}
            title="Kurse aus ILIAS"
            text="Mit deinem Uni-Login stehen hier deine Kurse und Gruppen aus ILIAS, mit ihren Unterlagen."
          />
        ) : courses.length ? (
          <RowGroup label="Kurse und Gruppen in ILIAS">
            {courses.map((folder) => (
              <FolderEntryRow
                key={folder.id}
                folder={folder}
                today={today}
                title={folderTitle(folder)}
                news={false}
                onPress={() => openFolder(folder)}
              />
            ))}
          </RowGroup>
        ) : (
          <EmptyState text="Deine Kurse und Gruppen aus ILIAS erscheinen hier nach dem ersten Abgleich." />
        )}
      </Section>
    </Screen>
  );
}
