import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { cleanText, renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../../native/desktopPlatform", () => ({ desktopScreens: () => false }));
vi.mock("../../native/documentFiles", () => ({ studentFolder: null }));
vi.mock("../../native/folderChoice", () => ({ folderChoice: null }));
vi.mock("../../runtime/eduVpn", () => ({ eduVpnLink: () => ({ label: "", url: "" }), vpnLoginText: () => "" }));
vi.mock("../../state/store", () => ({
  useActions: () => ({}),
  useSnapshotSelector: <T,>(select: (s: { connections: { uniLogin: object } }) => T) =>
    select({ connections: { uniLogin: {} } }),
}));

import { dotsFor, LoginTrialContext } from "./loginTrial";
import { UniLoginForm } from "./UniLoginForm";

describe("UniLoginForm", () => {
  it("says where the password is kept and where it goes, before its fields", () => {
    const text = cleanText(renderUi(<UniLoginForm onDone={vi.fn()} />).text());
    const promise = text.indexOf(
      "Dein Passwort wird verschlüsselt auf diesem Gerät gespeichert und nur an die Uni Tübingen gesendet.",
    );
    expect(promise).toBeGreaterThanOrEqual(0);
    expect(promise).toBeLessThan(text.indexOf("Benutzername"));
  });

  it("is a login for iOS's Passwords, except in the first start's test row, whose password field is open and keeps only dots", () => {
    const fields = (form: ReactElement) =>
      renderUi(form)
        .findAllByType("TextInput")
        .map(({ props }) => [props.textContentType, props.secureTextEntry ?? false]);
    const form = <UniLoginForm onDone={vi.fn()} />;
    expect(fields(form)).toEqual([
      ["username", false],
      ["password", true],
    ]);
    expect(fields(<LoginTrialContext.Provider value>{form}</LoginTrialContext.Provider>)).toEqual([
      ["none", false],
      ["none", false],
    ]);
    expect(dotsFor("geheim")).toBe("••••••");
  });
});
