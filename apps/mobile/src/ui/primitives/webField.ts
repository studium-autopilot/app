/**
 * What a text field tells the web's screen readers and password managers (the Windows app, docs/desktop.md): the page draws its
 * label as text of its own, not as a `<label>`, so the field takes it as its name there. On iOS both stay as they were: VoiceOver
 * reads the field as before, and `textContentType` decides what iOS fills in.
 */

/**
 * The field's accessible name: the label above it, on every platform (VoiceOver and TalkBack read a field without one by its
 * value alone, "Textfeld"); a name the caller gives wins.
 */
export const fieldName = (label: string | undefined, own?: string): { accessibilityLabel?: string } => {
  const name = own ?? label;
  return name ? { accessibilityLabel: name } : {};
};

/**
 * A login password's autofill hint: on the web the HTML token for the password of an existing login, so a password manager offers
 * the saved one and doesn't suggest a new one ("password" is no token there); "password" on iOS, as before.
 */
export const passwordAutoComplete = (os: string): "current-password" | "password" => (os === "web" ? "current-password" : "password");
