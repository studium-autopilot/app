import type { MailFilter, MailFolder } from "@studium-autopilot/uni";
import { Pressable, StyleSheet, View } from "react-native";
import {
  Button,
  Icon,
  ICON,
  PRESSED_OPACITY,
  SearchField,
  Segmented,
  showActionSheet,
  SPACE,
  TAP,
  Txt,
  useTheme,
} from "../../ui";
import { folderName, isMainFolder, MAIN_FOLDERS } from "./mailFolders";
import { useFolder, useFolders } from "./mailStore";

const FILTER_LABEL: Readonly<Record<MailFilter, string>> = { unread: "Ungelesene", flagged: "Markierte" };

/** Under the list's title: the three main folders, the search through the folder shown, and what the list is narrowed to. */
export function ListTools({
  folder,
  onFolder,
  search,
  onSearch,
  filter,
  onFilter,
}: {
  folder: MailFolder;
  onFolder: (folder: MailFolder) => void;
  search: string;
  onSearch: (text: string) => void;
  filter: MailFilter | null;
  onFilter: (filter: MailFilter | null) => void;
}) {
  const { colors } = useTheme();
  const inbox = useFolder("inbox");
  const folders = useFolders();
  const choose = () => {
    const filters: readonly (MailFilter | null)[] = [null, "unread", "flagged"];
    showActionSheet(
      {
        title: "Zeigen",
        options: [...filters.map((key) => (key ? FILTER_LABEL[key] : "Alle Mails")), "Abbrechen"],
        cancelButtonIndex: filters.length,
      },
      (index) => {
        const next = filters[index];
        if (next !== undefined) onFilter(next);
      },
    );
  };
  return (
    <View style={styles.tools}>
      {isMainFolder(folder) ? (
        <Segmented
          options={MAIN_FOLDERS.map((key) => ({
            key,
            label: folderName(key, null),
            news: key === "inbox" ? (inbox.unseen ?? 0) : 0,
          }))}
          value={folder}
          onChange={onFolder}
        />
      ) : null}
      <View style={styles.line}>
        <View style={styles.search}>
          <SearchField value={search} onChange={onSearch} placeholder={`${folderName(folder, folders)} durchsuchen`} />
        </View>
        <Pressable
          onPress={choose}
          accessibilityRole="button"
          accessibilityLabel={filter ? `Filter: ${FILTER_LABEL[filter]}` : "Filtern"}
          style={({ pressed }) => [styles.filter, pressed ? { opacity: PRESSED_OPACITY } : null]}
        >
          <Icon
            name={filter ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease.circle"}
            size={ICON.bar}
            color={colors.accentText}
          />
        </Pressable>
      </View>
      {filter ? (
        <View style={styles.line}>
          <Txt variant="meta" tone="muted" style={styles.search}>
            {`Nur ${FILTER_LABEL[filter].toLowerCase()} Mails`}
          </Txt>
          <Button label="Alle zeigen" variant="quiet" small flush="trailing" onPress={() => onFilter(null)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tools: { gap: SPACE.s },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  search: { flex: 1, minWidth: 0 },
  filter: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center", marginRight: -SPACE.s },
});
