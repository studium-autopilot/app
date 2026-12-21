import { router } from "expo-router";
import { Fragment } from "react";
import { Linking, StyleSheet, Text } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { useTheme } from "../../ui";
import { openFolder } from "./openFolder";
import { linkDestination, linkName, type PageLinkTarget } from "./pageLink";
import { useFileActions } from "./useFileActions";
import type { NamedPlace, WeekRun } from "./weekNames";

const same = (text: string) => text;

/**
 * A line of a teacher's page as its runs (`lineRuns`): plain text, and links in the accent, underlined as links in running text
 * are (design.md), which open where `linkDestination` says; a run that names one of the course's Unterlagen (`WeekRun.place`)
 * opens that file or folder. `shown` sets each run's text for the screen (a table's dates, soft hyphens); `line`, how long a
 * link the line holds whole (`linkName`, a body line's unless given). Goes inside a `Txt`, whose size and colour the runs take.
 */
export function RunsText({
  runs,
  shown = same,
  line,
}: {
  runs: readonly WeekRun[];
  shown?: (text: string) => string;
  line?: number;
}) {
  return (
    <>
      {runs.map((run, index) => (
        <Fragment key={index}>
          {run.place ? (
            <PlaceLink text={linkName(shown(run.text), line)} place={run.place} />
          ) : run.target ? (
            <PageLink text={linkName(shown(run.text), line)} target={run.target} />
          ) : (
            shown(run.text)
          )}
        </Fragment>
      ))}
    </>
  );
}

/** A name in a week plan that one of the course's files or folders carries: it opens the file (QuickLook) or the folder's page. */
function PlaceLink({ text, place }: { text: string; place: NamedPlace }) {
  const { colors } = useTheme();
  const files = useFileActions();
  const open = () => (place.kind === "file" ? void files.open(place.file) : openFolder(place.folder));
  return (
    <Text onPress={open} accessibilityRole="link" style={[styles.link, { color: colors.accentText }]}>
      {text}
    </Text>
  );
}

function PageLink({ text, target }: { text: string; target: PageLinkTarget }) {
  const { colors } = useTheme();
  const documents = useSnapshotSelector((s) => s.documents);
  const open = () => {
    const destination = linkDestination(target, (id) => documents.folder(id));
    if (destination.kind === "folder") openFolder(destination.row);
    // The composer with the address filled in, as MailBody opens a mailto link: the student writes and sends.
    else if (destination.kind === "mail") router.push({ pathname: "/mail-neu", params: { an: destination.to } });
    else void Linking.openURL(destination.url);
  };
  return (
    <Text onPress={open} accessibilityRole="link" style={[styles.link, { color: colors.accentText }]}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  link: { textDecorationLine: "underline" },
});
