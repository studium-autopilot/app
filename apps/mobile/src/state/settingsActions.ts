/**
 * Einstellungen' device settings: appearance and colours, where the documents live, sync with the other devices, notifications,
 * and the ≡ list's folded modules. `createAppStore` spreads them into its actions and passes what they set off.
 */
import type { StudyData } from "@studium-autopilot/core";
import type { Notifier } from "../native/notifier";
import { chooseStorage } from "../services/documentStorage";
import { replanNotifications } from "../services/notifications";
import { setDevice, type Runtime } from "../services/runtime";
import type { Act } from "./learningActions";
import type { AppActions } from "./store";
import type { SyncWork } from "./syncWork";

type SettingsActions = Pick<
  AppActions,
  | "setAppearance"
  | "setColourSet"
  | "setDocumentStorage"
  | "setSync"
  | "setNotifications"
  | "setChangeNotifications"
  | "setMenuModulesOpen"
  | "setModulePart"
>;

export interface SettingsEffects {
  emit(): void;
  /** The widgets carry their colours in their timeline. */
  writeWidgets(r: Runtime): void;
  /** The files follow the chosen folder, between refreshes. */
  settleFiles(r: Runtime): Promise<void>;
  syncs: SyncWork;
  notifier: Notifier;
  study(r: Runtime): StudyData;
}

export function settingsActions(act: Act, effects: SettingsEffects): SettingsActions {
  return {
    setAppearance: act((r, appearance) => setDevice(r, "appearance", appearance)),
    setColourSet: act(async (r, colourSet) => {
      await setDevice(r, "colourSet", colourSet);
      // Without a new timeline the widgets would keep the other set until a refresh.
      effects.writeWidgets(r);
    }),
    setDocumentStorage: act(async (r, root) => {
      await chooseStorage(r, root);
      effects.emit();
      await effects.settleFiles(r);
    }),
    setSync: act((r, on) => effects.syncs.setOn(r, on)),
    setNotifications: act(async (r, on) => {
      await setDevice(r, "notificationsOn", on);
      if (on && (await effects.notifier.permission()) === "undetermined") await effects.notifier.request();
      await replanNotifications(r, effects.study(r));
    }),
    setChangeNotifications: act((r, kind, on) =>
      setDevice(r, "changeNotifications", { ...r.device.changeNotifications, [kind]: on }),
    ),
    setMenuModulesOpen: act((r, open) => setDevice(r, "menuModulesOpen", open)),
    setModulePart: act((r, part) => setDevice(r, "modulePart", part)),
  };
}
