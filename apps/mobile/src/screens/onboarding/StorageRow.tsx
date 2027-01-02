import { MenuRow, RowGroup, SettingRow, useMenuSymbol } from "../../ui";
import { deviceWord } from "../settings/deviceWord";
import { desktopFolderRow, storageChoices, type StorageRoot } from "../settings/storageText";
import type { FolderPick } from "./FolderStep";

/**
 * Where the documents go, on the login's page: the sign-in is what brings the first ones. The device's own place is set from the
 * start, so nobody has to answer; a tap offers iCloud Drive, in the Windows app another folder. Android
 * asks for its folder in a step of its own (`FolderStep`), since nothing can be stored without it: no row here. `locked`: the
 * sign-in runs, and its first download takes the place as it is; the row only says where, too.
 */
export function StorageRow({
  value,
  locked,
  folder,
  onChange,
}: {
  value: StorageRoot;
  locked: boolean;
  /** The Windows app's folder; null elsewhere. */
  folder: FolderPick | null;
  onChange: (root: StorageRoot) => void;
}) {
  const device = deviceWord();
  const choices = storageChoices(device);
  const symbol = useMenuSymbol(value === "icloud" ? "icloud" : "folder", true);
  const chosen = choices.find((choice) => choice.key === value);
  if (device === "Android") return null;
  const onPc = device === "PC" ? desktopFolderRow(folder?.state ?? null, folder?.problem ?? null) : null;
  return (
    <RowGroup>
      {onPc ? (
        <SettingRow
          symbol="folder"
          title="Speicherort"
          state="Auf diesem PC"
          detail={onPc.detail}
          tone={onPc.warn ? "warn" : "muted"}
          active
          {...(folder && !locked && !onPc.moving ? { onPress: () => void folder.pick() } : {})}
        />
      ) : locked ? (
        (chosen ? [chosen] : choices).map(({ key, label, meta }) => (
          <SettingRow key={key} symbol="folder" title="Speicherort" state={label} detail={meta} active />
        ))
      ) : (
        <MenuRow
          title="Speicherort"
          value={value}
          options={choices.map(({ key, label }) => ({ key, label }))}
          onChange={onChange}
          symbol={symbol}
          {...(chosen ? { detail: chosen.meta } : {})}
        />
      )}
    </RowGroup>
  );
}
