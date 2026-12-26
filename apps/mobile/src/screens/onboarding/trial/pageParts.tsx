import { router } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Platform, View, type TextInput, type TextInputProps } from "react-native";
import { desktopScreens } from "../../../native/desktopPlatform";
import { Button, passwordAutoComplete, SPACE, Txt } from "../../../ui";
import { folderRow, NOT_LOCAL_TEXT } from "../folderText";
import { welcomeOffersJoin } from "../joinText";
import type { OnboardingStep } from "../onboardingSteps";
import type { FirstStart } from "./firstStart";
import type { PageAction } from "./PageShell";

/** The page's one button: on, the folder's picker until there is one, or the login. */
export function nextOf(start: FirstStart, page: OnboardingStep, onNext: () => void): PageAction {
  const { folder, login } = start;
  if (page === "login") return { label: "Verbinden", ...login.connect };
  if (page === "storage" && folder && folder.state?.kind !== "ready")
    return { label: "Ordner wählen", onPress: () => void folder.pick(), disabled: folder.state === null };
  return { label: page === "welcome" ? "Los geht’s" : "Weiter", onPress: onNext, disabled: start.held };
}

/** The Windows app's way to join the student's other devices. */
export function JoinWay({ start }: { start: FirstStart }) {
  if (!welcomeOffersJoin(desktopScreens(), start.relay)) return null;
  return (
    <Button
      label="Ich nutze die App schon auf einem anderen Gerät"
      variant="quiet"
      flush="leading"
      onPress={() => router.push("/verbinden")}
    />
  );
}

/** Android's folder: which one, and what was wrong with the last pick. */
export function FolderWords({ start }: { start: FirstStart }) {
  const row = folderRow(start.folder?.state ?? null);
  return (
    <View style={{ gap: SPACE.s }}>
      <Txt variant="rowTitle">{row.title}</Txt>
      {row.meta ? (
        <Txt variant="body" tone="muted">
          {row.meta}
        </Txt>
      ) : null}
      {start.folder?.notLocal ? (
        <Txt variant="meta" tone="warn">
          {NOT_LOCAL_TEXT}
        </Txt>
      ) : null}
    </View>
  );
}

/**
 * The native field holds what is typed, and the page only listens: driven by the page's state instead, the search lost letters
 * while a long list was being exchanged under it (seen on the simulator, 26.12.: "eom" for "econom"). Emptied from the page, the
 * field empties too.
 */
export function useWritten({ value = "", onChangeText }: Pick<TextInputProps, "value" | "onChangeText">) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const typed = useRef(value);
  // The same for good: a new one would be written into the field like a value.
  const [first] = useState(value);
  useEffect(() => {
    if (value !== "" || typed.current === "") return;
    typed.current = "";
    ref.current?.clear();
  }, [value]);
  return {
    ref,
    onChangeText: (text: string) => {
      typed.current = text;
      onChangeText?.(text);
    },
    ...(Platform.OS === "web" ? { value } : { value: undefined, defaultValue: first }),
  };
}

/** The field's line or frame shows the focus: on the web the browser's ring round the bare text stays away (`webChromeCss`). */
export const OWN_FOCUS = Platform.OS === "web" ? ({ dataSet: { ownFocus: "1" } } as object) : null;

export const USER_FIELD = {
  label: "Benutzername",
  autoCapitalize: "none",
  autoCorrect: false,
  textContentType: "username",
  autoComplete: "username",
  placeholder: "zxabc01",
  returnKeyType: "next",
} as const satisfies TextInputProps & { label: string };

export const PASSWORD_FIELD = {
  label: "Passwort",
  secureTextEntry: true,
  textContentType: "password",
  autoComplete: passwordAutoComplete(Platform.OS),
  returnKeyType: "go",
} as const satisfies TextInputProps & { label: string };
