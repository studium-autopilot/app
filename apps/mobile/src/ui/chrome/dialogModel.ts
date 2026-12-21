/**
 * What the app's action sheet and text prompt take, in the shape of iOS's own calls (`ActionSheetIOS.showActionSheetWithOptions`,
 * `Alert.prompt`), so iOS and the web harness get them unchanged (`actionSheet.ts`, `prompt.ts`); and the rows and buttons the
 * Android sheet and dialog draw from them (`actionSheet.android.ts`, `prompt.android.ts`), where iOS's calls throw or do nothing.
 * The Windows app draws the same for iOS's calls, and for `Alert.alert` too (`web-shims/react-native`).
 */

export interface ActionSheetOptions {
  options: string[];
  title?: string;
  message?: string;
  cancelButtonIndex?: number;
  destructiveButtonIndex?: number | number[];
  disabledButtonIndices?: number[];
}

/** Shows the options; `onChoose` gets the index of the one tapped, or `cancelButtonIndex` when the sheet is dismissed. */
export type ShowActionSheet = (options: ActionSheetOptions, onChoose: (index: number) => void) => void;

export type ButtonRole = "default" | "cancel" | "destructive";

export interface SheetRow {
  index: number;
  label: string;
  role: ButtonRole;
  disabled: boolean;
}

/** The sheet as Android draws it: the options in their order, the cancel option apart at the end. */
export interface SheetModel {
  title?: string;
  message?: string;
  rows: SheetRow[];
  cancel: SheetRow | null;
}

export function sheetModel({
  options,
  title,
  message,
  cancelButtonIndex,
  destructiveButtonIndex,
  disabledButtonIndices,
}: ActionSheetOptions): SheetModel {
  const destructive = new Set([destructiveButtonIndex ?? []].flat());
  const all = options.map((label, index): SheetRow => ({
    index,
    label,
    role: index === cancelButtonIndex ? "cancel" : destructive.has(index) ? "destructive" : "default",
    disabled: disabledButtonIndices?.includes(index) ?? false,
  }));
  return {
    ...(title ? { title } : {}),
    ...(message ? { message } : {}),
    rows: all.filter((row) => row.role !== "cancel"),
    cancel: all.find((row) => row.role === "cancel") ?? null,
  };
}

export interface PromptButton {
  text: string;
  style?: ButtonRole;
  /** Gets the field's text. */
  onPress?: (value?: string) => void;
}

export type PromptType = "plain-text" | "secure-text";

/** A dialog with a text field and `buttons`; dismissing it runs the cancel button. */
export type ShowPrompt = (
  title: string,
  message: string | undefined,
  buttons: PromptButton[],
  type?: PromptType,
  defaultValue?: string,
) => void;

/** The prompt as Android draws it: Return runs `submit` (the last button that doesn't cancel), the back button `cancel`. */
export interface PromptModel {
  title: string;
  message?: string;
  /** False for an alert (`alertModel`): the dialog has no text field. */
  field: boolean;
  secure: boolean;
  initial: string;
  buttons: { label: string; role: ButtonRole; run: (value: string) => void }[];
  cancel: number | null;
  submit: number | null;
}

export function promptModel(
  title: string,
  message: string | undefined,
  buttons: PromptButton[],
  type: PromptType = "plain-text",
  defaultValue = "",
): PromptModel {
  const rows = buttons.map(({ text, style, onPress }) => ({
    label: text,
    role: style ?? "default",
    run: (value: string) => onPress?.(value),
  }));
  const cancel = rows.findIndex((row) => row.role === "cancel");
  const submit = rows.map((row) => row.role !== "cancel").lastIndexOf(true);
  return {
    title,
    ...(message ? { message } : {}),
    field: true,
    secure: type === "secure-text",
    initial: defaultValue,
    buttons: rows,
    cancel: cancel >= 0 ? cancel : null,
    submit: submit >= 0 ? submit : null,
  };
}

/**
 * `Alert.alert`'s dialog without a field, as the Windows app draws it (`web-shims/react-native`): no buttons is one "OK", and a
 * lone button is also what Escape or a click beside it runs, as an alert can't close without its answer. With several buttons and
 * none that cancels, `cancel` stays null and only a button closes it (`PromptView`).
 */
export function alertModel(
  title: string,
  message: string | undefined,
  buttons: PromptButton[] | undefined,
): PromptModel {
  const model = promptModel(title, message, buttons?.length ? buttons : [{ text: "OK" }]);
  const lone = model.buttons.length === 1 ? 0 : null;
  return { ...model, field: false, cancel: model.cancel ?? lone };
}

/**
 * Whether Escape, the back button or a tap beside the dialog leave it open: an alert none of whose buttons cancels, as iOS's
 * can't be closed unanswered ("Neue Verbindung: … Warst du das?": closed without an answer, its queue would wait for one forever).
 */
export const staysOpen = (prompt: PromptModel): boolean => !prompt.field && prompt.cancel === null;
