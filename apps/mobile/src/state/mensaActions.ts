/** The Mensa page's actions: load a plan, choose the canteen, set prices and filters. */
import { chooseCanteen, leaveOut, loadMensa, setMensaPrefs, shownCanteen } from "../services/mensa";
import type { Act } from "./learningActions";
import type { MensaActions } from "./mensa";

export function mensaActions(act: Act): MensaActions {
  return {
    loadMensa: act((r, canteen, force = false) => loadMensa(r, canteen ?? shownCanteen(r), force)),
    chooseCanteen: act((r, canteen) => chooseCanteen(r, canteen)),
    setPrefs: act((r, prefs) => setMensaPrefs(r, prefs)),
    leaveOut: act((r, code, on) => leaveOut(r, code, on)),
  };
}
