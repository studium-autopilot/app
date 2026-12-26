import { router } from "expo-router";
import { Platform, View, type TextInputProps } from "react-native";
import { desktopScreens } from "../../../native/desktopPlatform";
import { Button, passwordAutoComplete, SPACE, Txt } from "../../../ui";
import { folderRow, NOT_LOCAL_TEXT } from "../folderText";
import { welcomeOffersJoin, welcomeOffersObsidian } from "../joinText";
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

/** The welcome's way over from Obsidian, and what it says where Obsidian isn't there. */
export function ObsidianWay({ start }: { start: FirstStart }) {
  if (!welcomeOffersObsidian(desktopScreens())) return null;
  return (
    <View>
      <Button label="Von Obsidian umsteigen" variant="quiet" flush="leading" onPress={start.pull} />
      {start.noObsidian ? (
        <Txt variant="meta" tone="muted">
          Obsidian ist auf diesem Gerät nicht installiert. Richte die App hier ein.
        </Txt>
      ) : null}
    </View>
  );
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
