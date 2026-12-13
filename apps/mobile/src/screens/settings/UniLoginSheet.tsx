import { router } from "expo-router";
import { useSnapshot } from "../../state/store";
import { LOGIN_STATE_WORD } from "../../ui/labels";
import { RowGroup } from "../../ui/RowGroup";
import { SheetScreen } from "../../ui/SheetScreen";
import { useToast } from "../../ui/Toast";
import { SettingRow } from "./SettingRow";
import { SignOutButton } from "./SignOutButton";
import { UniLoginForm } from "./UniLoginForm";

/** The Uni-Login sheet: who is connected with "Abmelden", or the form (with "Abmelden" while a stored login has a problem). */
export function UniLoginSheet() {
  const { connections } = useSnapshot();
  const toast = useToast();
  const login = connections.uniLogin;
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const signOut = <SignOutButton onDone={close} />;
  return (
    <SheetScreen title="Uni-Login" closeLabel={login.state === "verified" ? "Fertig" : "Abbrechen"} keyboard>
      {login.state === "verified" ? (
        <>
          <RowGroup>
            <SettingRow symbol="key" title={login.userName ?? ""} state={LOGIN_STATE_WORD.verified} />
          </RowGroup>
          {signOut}
        </>
      ) : (
        <>
          <UniLoginForm
            onDone={() => {
              toast({ text: "Verbunden." });
              close();
            }}
          />
          {/* A rejected or paused login stays in the Keychain until it is replaced or signed out. */}
          {login.stored && login.state !== "checking" ? signOut : null}
        </>
      )}
    </SheetScreen>
  );
}
