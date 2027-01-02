/**
 * Einstellungen' device settings: appearance and colours, where the documents live, sync with the other devices, notifications,
 * and the ≡ list's folded modules. `createAppStore` spreads them into its actions and passes what they set off.
 */
import type { StudyData } from "@studium-autopilot/core";
import { chooseStorage } from "../services/documentStorage";
import { switchNotifications } from "../services/notifications";
import { setDevice, type Runtime } from "../services/runtime";
import type { Act } from "./learningActions";
import type { SettingsActions } from "./settings";
import type { SyncWork } from "./syncWork";

export interface SettingsEffects {
  emit(): void;
  /** The widgets carry their colours in their timeline. */
  writeWidgets(r: Runtime): void;
  /** The files follow the chosen folder, between refreshes. */
  settleFiles(r: Runtime): Promise<void>;
  syncs: SyncWork;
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
    setNotifications: act((r, on) => switchNotifications(r, on, () => effects.study(r))),
    allowPunctualReminders: act((r) => r.deps.notifier.punctual?.open() ?? Promise.resolve()),
    setChangeNotifications: act((r, kind, on) =>
      setDevice(r, "changeNotifications", { ...r.device.changeNotifications, [kind]: on }),
    ),
    setMenuModulesOpen: act((r, open) => setDevice(r, "menuModulesOpen", open)),
    setDatesView: act((r, view) => setDevice(r, "datesView", view)),
    putAwayLoginCard: act((r) => setDevice(r, "loginCardPutAway", true)),
  };
}
