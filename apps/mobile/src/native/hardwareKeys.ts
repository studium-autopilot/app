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
  addListener(event: "onKey", hear: (key: PageKeyPress & Omit<KeyPlace, "picker">) => void): void;
}

export interface KeyListener {
  keys: readonly string[];
  take: (press: PageKeyPress, place: KeyPlace) => boolean;
  /** It listens for an open panel: for every listener that is an open dialog. */
  panel: boolean;
}

const native = Platform.OS === "web" ? null : requireOptionalNativeModule<HardwareKeysModule>("HardwareKeys");

export const hearsHardwareKeys = native !== null;

const listeners = new Set<KeyListener>();

const tell = () => native?.take([...new Set([...listeners].flatMap((listener) => listener.keys))]);

// As the page's own listeners in the Windows app: each hears the key, in the order they came.
native?.addListener("onKey", ({ editing, typed, dialog, ...press }) => {
  const heard = [...listeners];
  const place = { editing, typed, picker: false, dialog: dialog || heard.some((listener) => listener.panel) };
  for (const listener of heard) listener.take(press, place);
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
