import { toBerlin, type IsoDate } from "@studium-autopilot/core";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { ChangeInfo } from "../../state/documents";
import { DenseRow } from "../../ui/DenseRow";
import { count, shortDate } from "../../ui/format";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { DiffText } from "./DiffText";
import { diffPreview } from "./diffPreview";

/**
 * A page of text in the module page's tree: the Kursseite as its first row, where ILIAS shows the course's page above the
 * folders, or a folder's own page as the first row inside it. When its text changed, "Text geändert · Mo 16.11." and the
 * sentence the change is in, new words marked (`diffPreview`, never cut), as an edit's row always showed it; open, the whole
 * page in place with every change marked (`body`), which says the rest. Opening it counts as seen (`onOpen`: `useSeenOnLeave`, Philip, 11.11.: "bis
 * man ausklappt").
 */
export function TreePage({
  title,
  changes,
  today,
  open,
  onToggle,
  body,
}: {
  title: string;
  /** The page's edits the student hasn't seen; several with several courses. */
  changes: readonly ChangeInfo[];
  today: IsoDate;
  open: boolean;
  onToggle: () => void;
  body: ReactNode;
}) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const [change] = changes;
  const units = changes.flatMap((one) => one.units);
  const [first] = units;
  const more = units.length - 1;
  const day = change ? shortDate(toBerlin(Math.max(...changes.map((one) => one.at))).date, today) : null;
  return (
    <View>
      <DenseRow
        roomy={false}
        inline
        lightTitle
        leading={<Icon name="doc.richtext" size={ICON.row} color={colors.muted} />}
        title={title}
        // Open, the page marks its edits itself at its top (`PageSections`).
        states={change && !open ? [{ label: "Text geändert", tone: "info" }] : undefined}
        meta={open ? undefined : (day ?? undefined)}
        below={
          change && first && !open ? (
            <>
              <DiffText parts={diffPreview(first.parts)} variant="meta" />
              {more > 0 ? (
                <Txt variant="small" tone="muted">
                  {`und ${count(more, "weitere Stelle", "weitere Stellen")}`}
                </Txt>
              ) : null}
            </>
          ) : undefined
        }
        end={{ kind: "disclosure", open }}
        onPress={onToggle}
        accessibilityLabel={`${title}${change ? ", Text geändert" : ""}, ${open ? "zuklappen" : "aufklappen"}`}
      />
      {open ? <View style={[styles.body, { paddingHorizontal: pad }]}>{body}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingBottom: SPACE.l, paddingTop: SPACE.xs },
});
