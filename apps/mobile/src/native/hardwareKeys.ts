/**
 * The keys of a keyboard connected to an iPhone, iPad or Android device (`modules/hardware-keys`), for `runtime/usePageKeys.ts`. The
 * native part takes only the keys somebody listens for now and leaves every other to the system. Nothing in a binary from before
 * runtimes 12 and a7, and on the web, whose page hears its keys itself.
 */
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import type { KeyPlace, PageKeyPress } from "../runtime/pageKeys";

interface HardwareKeysModule {
  /** The keys to take from now on, as `BACK_KEYS` writes them; none gives them all back. */
  take(keys: string[]): void;
  addListener(event: "onKey", hear: (key: PageKeyPress & Omit<KeyPlace, "picker"> & { modal?: boolean }) => void): void;
}

export interface KeyListener {
  keys: readonly string[];
  take: (press: PageKeyPress, place: KeyPlace) => boolean;
  /** It listens for a panel or sheet over the page: an open dialog to every other listener. */
  panel: boolean;
  /** It takes Esc for the field being typed in, before the page or panel around it. */
  field?: boolean;
}

const native = Platform.OS === "web" ? null : requireOptionalNativeModule<HardwareKeysModule>("HardwareKeys");

export const hearsHardwareKeys = native !== null;

const listeners = new Set<KeyListener>();

const tell = () => native?.take([...new Set([...listeners].flatMap((listener) => listener.keys))]);

// As the page's own listeners in the Windows app: each hears the key, in the order they came.
// `modal` is an open `Modal` of the app's own, which its panel's listener closes (iOS; an Android one hears its keys itself).
native?.addListener("onKey", ({ editing, typed, dialog, modal = false, ...press }) => {
  const heard = [...listeners];
  const panel = heard.findLast((listener) => listener.panel);
  const top = press.key === "Escape" ? heard.findLast((listener) => listener.panel || listener.field) : panel;
  for (const listener of heard) {
    const covered = listener !== top && (modal || top !== undefined);
    listener.take(press, { editing, typed, picker: false, dialog: dialog || covered });
  }
});

export function listenHardwareKeys(listener: KeyListener): () => void {
  if (!native) return () => undefined;
  listeners.add(listener);
  tell();
  return () => {
    listeners.delete(listener);
    tell();
  };
}

/** Esc for a panel or sheet over the page, or a field in them (`EscapeKeyProvider`): of several, only the topmost hears it. */
export function listenEscape(onEscape: () => void, field = false): () => void {
  return listenHardwareKeys({
    keys: ["Escape"],
    panel: !field,
    field,
    take: (press, place) => {
      if (press.key !== "Escape" || press.repeat || place.dialog) return false;
      onEscape();
      return true;
    },
  });
}
