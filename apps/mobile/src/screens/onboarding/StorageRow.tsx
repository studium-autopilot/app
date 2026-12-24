import { MenuRow, RowGroup, SettingRow, useMenuSymbol } from "../../ui";
import { deviceWord } from "../settings/deviceWord";
import { storageChoices, type StorageRoot } from "../settings/storageText";

/**
 * Where the documents go, on the login's page: the sign-in is what brings the first ones. The device's own place is set from the
 * start, so nobody has to answer; a tap offers iCloud Drive. The Windows app has one place and its row only says where. Android
 * asks for its folder in a step of its own (`FolderStep`), since nothing can be stored without it: no row here. `locked`: the
 * sign-in runs, and its first download takes the place as it is; the row only says where, too.
 */
export function StorageRow({
  value,
  locked,
  onChange,
}: {
  value: StorageRoot;
  locked: boolean;
  onChange: (root: StorageRoot) => void;
}) {
  const device = deviceWord();
  const choices = storageChoices(device);
  const symbol = useMenuSymbol(value === "icloud" ? "icloud" : "folder", true);
  const chosen = choices.find((choice) => choice.key === value);
  if (device === "Android") return null;
  return (
    <RowGroup>
      {device === "PC" || locked ? (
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
