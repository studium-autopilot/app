import { Keyboard } from "react-native";
import type { UniLogin } from "../../../settings/UniLoginForm";
import type { FolderPick } from "../../FolderStep";
import type { Page } from "../model/flow";
import type { KeyProps } from "../parts/Key";
import type { TopBarProps } from "../parts/TopBar";

interface Keyed {
  page: Page;
  /** The university can't be reached from here. */
  away: boolean;
  onGo: (to: Page) => void;
}

interface KeyInput extends Keyed {
  /** The university said who they are. */
  told: boolean;
  /** Everything this page asks is said. */
  answered: boolean;
  login: UniLogin;
  folder: FolderPick | null;
  /** The sign-in, or what has to be there before it. */
  signIn: Page;
  onConfirmed: () => void;
}

/** The one button of a page; null for a page whose list is the answer. */
export function keyOf(input: KeyInput): KeyProps | null {
  const { page, away, onGo, told, answered, login, folder, signIn, onConfirmed } = input;
  switch (page) {
    case "start":
      return { label: "Mit der Uni verbinden", onPress: () => onGo(signIn) };
    case "folder":
      return { label: "Ordner wählen", disabled: folder?.state === null, onPress: () => void folder?.pick() };
    case "login":
      if (away) return { label: "Studiengang selbst wählen", onPress: () => onGo("programme") };
      return {
        label: "Verbinden",
        disabled: login.connect.disabled,
        onPress: () => {
          Keyboard.dismiss();
          login.connect.onPress();
        },
      };
    case "semester":
      return { label: told ? "Stimmt" : "Weiter", disabled: !answered, onPress: onConfirmed };
    default:
      return null;
  }
}

interface AsideInput extends Keyed {
  /** The Windows app, where the build can join the student's other devices. */
  joins: boolean;
  onAgain: () => void;
  onJoin: () => void;
}

/** What can be done instead of it. */
export function asideOf({ page, away, onGo, joins, onAgain, onJoin }: AsideInput): TopBarProps["other"] {
  if (page === "start")
    return joins
      ? {
          label: "Mit deinen Geräten verbinden",
          hint: "Wenn du die App schon auf einem anderen Gerät nutzt.",
          onPress: onJoin,
        }
      : null;
  if (page === "login" && away) return { label: "Nochmal prüfen", onPress: onAgain };
  if (page === "login" || page === "folder")
    return { label: "Später", hint: "Du wählst deinen Studiengang selbst.", onPress: () => onGo("programme") };
  return null;
}
