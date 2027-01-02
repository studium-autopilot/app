/**
 * What the Store package has beyond the release (`store.mjs`): programs Windows starts by themselves, and their entries in the manifest.
 * `storeCheck.mjs` holds the package to these lists. Everything here is for the package only: Windows starts such a program for an app
 * with a package identity, which the installer's app doesn't have.
 */

/** A click on a reminder Windows showed while the app was closed starts the app (Electron's `app.setToastActivatorCLSID`). */
export const CLICK_CLASS_ID = "7D5A1E0B-52C4-4B0E-9C0B-3B5D0C5B9A61";
/** The timed task that shows what came due while the PC was off (`src/reminders/Program.cs`, which names it too). */
export const TASK_CLASS_ID = "B0A3E5C7-0F4D-4E5B-8E52-6C1A7F0D2E94";

/** Programs Windows starts through COM; Windows adds `-Embedding` to `arguments`. One `com:Extension` holds them all. */
export const COM_SERVERS = [
  { executable: "Studium Autopilot.exe", arguments: "", displayName: "Studium Autopilot", classId: CLICK_CLASS_ID },
  {
    executable: "reminders.exe",
    arguments: "",
    displayName: "Studium Autopilot: Erinnerungen",
    classId: TASK_CLASS_ID,
  },
];

/** Other entries: the category, and the whole element with the namespaces electron-builder's manifest doesn't declare. */
export const EXTENSIONS = [
  {
    category: "windows.toastNotificationActivation",
    xml: `<desktop:Extension Category="windows.toastNotificationActivation"><desktop:ToastNotificationActivation ToastActivatorCLSID="${CLICK_CLASS_ID}" /></desktop:Extension>`,
  },
];

/** Files beside the app's exe: `from` is relative to `apps/desktop`, `to` to the package's `app` folder. */
export const HELPERS = [{ from: "dist/reminders.exe", to: "reminders.exe" }];

const escape = (value) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** The content of the manifest's `<Extensions>` (electron-builder's `appx.customExtensionsPath`). */
export function extensionsXml() {
  const servers = COM_SERVERS.map(
    (server) =>
      `<com:ExeServer Executable="app\\${escape(server.executable)}"${server.arguments ? ` Arguments="${escape(server.arguments)}"` : ""} DisplayName="${escape(server.displayName)}"><com:Class Id="${server.classId}" /></com:ExeServer>`,
  );
  return [
    ...EXTENSIONS.map((extension) => extension.xml),
    `<com:Extension xmlns:com="http://schemas.microsoft.com/appx/manifest/com/windows10" Category="windows.comServer"><com:ComServer>${servers.join("")}</com:ComServer></com:Extension>`,
  ].join("\n");
}
