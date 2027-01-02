import { beforeEach, describe, expect, it, vi } from "vitest";
import { BACK_KEYS, isBackKey, PAGE_KEYS, pageShortcut, REVIEW_KEYS, reviewKey } from "../runtime/pageKeys";
import { MAIL_KEYS, isSendKey, mailKeyOf, SEND_KEYS } from "../screens/mail/mailKeys";

const device = vi.hoisted(() => ({
  taken: [] as string[],
  press: (_key: object): void => undefined,
}));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo-router", () => ({ router: {}, useFocusEffect: () => undefined }));
vi.mock("expo", () => ({
  requireOptionalNativeModule: () => ({
    take: (keys: string[]) => void (device.taken = keys),
    addListener: (_event: string, hear: (key: object) => void) => void (device.press = hear),
  }),
}));

const { listenEscape, listenHardwareKeys } = await import("./hardwareKeys");

const PAGE = { editing: false, typed: false, picker: false, dialog: false };
/** The press a key of these lists stands for. */
const pressOf = (chord: string) => {
  const key = chord.replace(/^(?:Ctrl|Alt)\+/, "");
  const none = { metaKey: false, shiftKey: false, repeat: false };
  return { key, ctrlKey: chord.startsWith("Ctrl+"), altKey: chord.startsWith("Alt+"), ...none };
};
const press = (chord: string, place: Partial<typeof PAGE & { modal: boolean }> = {}) => {
  const { picker: _, ...rest } = { ...PAGE, ...place };
  device.press({ ...pressOf(chord), ...rest });
};

describe("the keys of a connected keyboard", () => {
  const stops: (() => void)[] = [];
  beforeEach(() => stops.splice(0).forEach((stop) => stop()));
  const listen = (keys: readonly string[], take = vi.fn(() => true), panel = false) => {
    stops.push(listenHardwareKeys({ keys, take, panel }));
    return take;
  };

  it("are taken from the system only while somebody listens for them", () => {
    listen(["Escape", "Ctrl+1"]);
    const stop = listenHardwareKeys({ keys: [" ", "Escape"], take: () => true, panel: false });
    expect(device.taken).toEqual(["Escape", "Ctrl+1", " "]);
    stop();
    expect(device.taken).toEqual(["Escape", "Ctrl+1"]);
  });

  it("reach every listener with where the focus is, and an open panel is a dialog to all of them", () => {
    const page = listen(BACK_KEYS);
    press("Escape", { editing: true, typed: true });
    expect(page).toHaveBeenLastCalledWith(pressOf("Escape"), { ...PAGE, editing: true, typed: true });
    listen(["Escape"], undefined, true);
    press("Escape");
    expect(page).toHaveBeenLastCalledWith(pressOf("Escape"), { ...PAGE, dialog: true });
  });

  it("go to the topmost panel or sheet alone, and to none under an alert", () => {
    const page = listen(BACK_KEYS);
    press("Escape", { modal: true });
    expect(page).toHaveBeenLastCalledWith(pressOf("Escape"), { ...PAGE, dialog: true });
    const closed: string[] = [];
    stops.push(listenEscape(() => closed.push("sheet")));
    press("Escape", { modal: true });
    stops.push(listenEscape(() => closed.push("menu")));
    press("Escape", { modal: true });
    press("Escape", { modal: true, dialog: true });
    expect(closed).toEqual(["sheet", "menu"]);
  });

  it("leave Esc to the field being typed in, and its other keys to the page", () => {
    const page = listen([...BACK_KEYS, ...PAGE_KEYS]);
    const done: string[] = [];
    stops.push(listenEscape(() => done.push("sheet")));
    const leave = listenEscape(() => done.push("field"), true);
    press("Escape", { editing: true, typed: true, modal: true });
    expect(done).toEqual(["field"]);
    leave();
    press("Escape", { editing: true, modal: true });
    expect(done).toEqual(["field", "sheet"]);

    stops.pop()?.();
    stops.push(listenEscape(() => done.push("field"), true));
    press("Ctrl+k", { editing: true, typed: true });
    expect(page).toHaveBeenLastCalledWith(pressOf("Ctrl+k"), { ...PAGE, editing: true, typed: true });
  });
});

describe("the lists of keys", () => {
  it("name only keys their rule takes, and a letter never while somebody types", () => {
    expect(BACK_KEYS.every((key) => isBackKey(pressOf(key), PAGE))).toBe(true);
    expect(PAGE_KEYS.every((key) => pageShortcut(pressOf(key), PAGE))).toBe(true);
    expect(SEND_KEYS.every((key) => isSendKey(pressOf(key)))).toBe(true);
    const revealed = (key: string) => ({ revealed: key !== " ", buttons: 4 });
    expect(REVIEW_KEYS.every((key) => reviewKey(pressOf(key), PAGE, revealed(key)))).toBe(true);
    expect(MAIL_KEYS.every((key) => mailKeyOf(pressOf(key), PAGE))).toBe(true);
    const typing = { ...PAGE, editing: true };
    expect(REVIEW_KEYS.some((key) => reviewKey(pressOf(key), typing, revealed(key)))).toBe(false);
    expect(MAIL_KEYS.some((key) => mailKeyOf(pressOf(key), typing))).toBe(false);
  });
});
