/**
 * What the Store package has beyond the release (`store.mjs`): programs Windows starts by themselves, and their entries in the manifest.
 * `storeCheck.mjs` holds the package to these lists. Everything here is for the package only: Windows starts such a program for an app
 * with a package identity, which the installer's app doesn't have.
 */

/** The app's link scheme (`scheme` in `apps/mobile/app.config.ts`); the installer writes the same itself (`installer.nsh`). */
const LINK_SCHEME = "studiumautopilot";

/** A click on a reminder Windows showed while the app was closed starts the app (Electron's `app.setToastActivatorCLSID`). */
export const CLICK_CLASS_ID = "7D5A1E0B-52C4-4B0E-9C0B-3B5D0C5B9A61";
/** The timed task that shows what came due while the PC was off (`src/reminders/Program.cs`, which names it too). */
export const TASK_CLASS_ID = "B0A3E5C7-0F4D-4E5B-8E52-6C1A7F0D2E94";
/** The widget board's way to the widgets (`src/widgets/Program.cs`, which names it too). */
export const WIDGETS_CLASS_ID = "3E9C1F52-6B7A-4D0C-A8E4-91D5C2B7F036";

/** Programs Windows starts through COM; Windows adds `-Embedding` to `arguments`. One `com:Extension` holds them all. */
export const COM_SERVERS = [
  { executable: "Studium Autopilot.exe", arguments: "", displayName: "Studium Autopilot", classId: CLICK_CLASS_ID },
  {
    executable: "reminders.exe",
    arguments: "",
    displayName: "Studium Autopilot: Erinnerungen",
    classId: TASK_CLASS_ID,
  },
  { executable: "widgets.exe", arguments: "", displayName: "Studium Autopilot: Widgets", classId: WIDGETS_CLASS_ID },
];

/**
 * The phones' home-screen widgets, in their order and with their words (`apps/mobile/app.config.ts`); `id` names a widget in the app's
 * file (`apps/mobile/widgets/windowsWidgets.ts`). Never "small": Windows puts that size on its lock screen, where no course title may
 * stand.
 */
export const WIDGETS = [
  { id: "next", name: "Nächste Frist", description: "Die nächste Frist oder Prüfung.", size: "medium" },
  {
    id: "today",
    name: "Heute",
    description: "Deine Lehrveranstaltungen heute und die nächste Frist.",
    size: "medium",
  },
  { id: "week", name: "Woche", description: "Dein Stundenplan für diese Woche.", size: "large" },
  { id: "learn", name: "Lernen", description: "Deine Lernzeit heute und die fälligen Karten.", size: "medium" },
];

const ICON = '<Icon Path="assets\\Square44x44Logo.png" />';
/** The board's picker shows `app\widgets\<id>.png`: the widget with the demo's content. */
const definition = ({ id, name, description, size }) =>
  `<Definition Id="${id}" DisplayName="${name}" Description="${description}" AllowMultiple="false"><Capabilities><Capability><Size Name="${size}" /></Capability></Capabilities><ThemeResources><Icons>${ICON}</Icons><Screenshots><Screenshot Path="app\\widgets\\${id}.png" DisplayAltText="${description}" /></Screenshots></ThemeResources></Definition>`;

/** Other entries: the category, and the whole element with the namespaces electron-builder's manifest doesn't declare. */
export const EXTENSIONS = [
  {
    category: "windows.protocol",
    xml: `<uap:Extension Category="windows.protocol"><uap:Protocol Name="${LINK_SCHEME}"><uap:DisplayName>Studium Autopilot</uap:DisplayName></uap:Protocol></uap:Extension>`,
  },
  {
    category: "windows.toastNotificationActivation",
    xml: `<desktop:Extension Category="windows.toastNotificationActivation"><desktop:ToastNotificationActivation ToastActivatorCLSID="${CLICK_CLASS_ID}" /></desktop:Extension>`,
  },
  {
    category: "windows.appExtension",
    xml: `<uap3:Extension xmlns:uap3="http://schemas.microsoft.com/appx/manifest/uap/windows10/3" Category="windows.appExtension"><uap3:AppExtension Name="com.microsoft.windows.widgets" DisplayName="Studium Autopilot" Id="widgets" PublicFolder="assets"><uap3:Properties><WidgetProvider><ProviderIcons>${ICON}</ProviderIcons><Activation><CreateInstance ClassId="${WIDGETS_CLASS_ID}" /></Activation><Definitions>${WIDGETS.map(definition).join("")}</Definitions></WidgetProvider></uap3:Properties></uap3:AppExtension></uap3:Extension>`,
  },
];

/** Files beside the app's exe: `from` is relative to `apps/desktop`, `to` to the package's `app` folder. */
export const HELPERS = [
  { from: "dist/reminders.exe", to: "reminders.exe" },
  { from: "dist/widgets.exe", to: "widgets.exe" },
  // Microsoft's (`widgets.mjs`), which `widgets.exe` calls.
  { from: "dist/Microsoft.Windows.Widgets.dll", to: "Microsoft.Windows.Widgets.dll" },
  ...WIDGETS.map(({ id }) => ({ from: `assets/widgets/${id}.png`, to: `widgets/${id}.png` })),
];

/** Files in the package's root, the one place where Windows looks for the types of a package's interfaces. */
export const ROOT_FILES = [{ from: "dist/Microsoft.Windows.Widgets.winmd", to: "Microsoft.Windows.Widgets.winmd" }];

/** The package's own `<Extensions>`, after its applications: the classes `widgets.exe` takes from Microsoft's library. */
export const PACKAGE_EXTENSIONS = `<Extension Category="windows.activatableClass.inProcessServer"><InProcessServer><Path>app\\Microsoft.Windows.Widgets.dll</Path>${[
  "WidgetManager",
  "WidgetUpdateRequestOptions",
]
  .map(
    (name) =>
      `<ActivatableClass ActivatableClassId="Microsoft.Windows.Widgets.Providers.${name}" ThreadingModel="both" />`,
  )
  .join("")}</InProcessServer></Extension>`;

/** electron-builder's manifest with them: its template has a place for the application's extensions only. */
export function withPackageExtensions(manifest) {
  const [before, after, ...more] = manifest.split("</Applications>");
  if (after === undefined || more.length > 0) throw new Error("the manifest's </Applications> isn't there once");
  return `${before}</Applications>\n  <Extensions>${PACKAGE_EXTENSIONS}</Extensions>${after}`;
}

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
