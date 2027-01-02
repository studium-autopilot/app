/**
 * What the Windows installer is (docs/desktop.md › Installer), as plain data for `dist.mjs` and its tests: an unsigned NSIS
 * installer per user, without admin rights and without any updater. Nothing in it phones home: no `publish` target, so
 * electron-builder writes no `app-update.yml`, and the app has no updater dependency.
 */

export const PRODUCT_NAME = "Studium Autopilot";
/**
 * The installed app's package name: electron-builder names the per-user install folder after it
 * (`%LOCALAPPDATA%\Programs\studium-autopilot`), rather than after the workspace's scoped name. Electron's app data still follows
 * the product name (`%APPDATA%\Studium Autopilot`).
 */
export const PACKAGE_NAME = "studium-autopilot";
/** The Publisher Windows shows for the app under Apps (the uninstall entry's `Publisher`): a name, no e-mail address. */
export const PUBLISHER = "Philip Walter";
/** The iOS app's bundle identifier: Windows derives the app's taskbar identity and the installer's GUID from it. Never change it. */
export const APP_ID = "io.github.pdotwalt.studiumautopilot";

/** The app's version, the one `apps/mobile/app.config.ts` gives the iPhone app, so a tester's report names the same version. */
export function appVersion(configSource) {
  const found = [...configSource.matchAll(/^\s*version:\s*"(\d+\.\d+\.\d+)",?\s*$/gm)].map((match) => match[1]);
  if (found.length !== 1) throw new Error(`app.config.ts: expected one \`version: "x.y.z"\`, found ${found.length}`);
  return found[0];
}

/**
 * Whether `dist.mjs` may build, asking `git(...args)` (it returns stdout): only from a working tree that is exactly the
 * checked-out commit. With a yes come the commit and the release build's environment, so the build can't start without asking.
 */
export function prepareRelease({ git, env }) {
  const dirty = dirtyPaths(git("status", "--porcelain", "-z", "--untracked-files=all"));
  const hidden = hiddenPaths(git("ls-files", "-v", "-z"));
  if (dirty.length > 0 || hidden.length > 0) {
    const lines = [];
    if (dirty.length > 0)
      lines.push(
        "the working tree has changes; a release (installer or Store package) is built from a commit only. Commit or remove:",
        ...listed(dirty),
      );
    if (hidden.length > 0) {
      lines.push(
        "git status hides changes to these files (assume-unchanged or skip-worktree); clear the flag with git update-index:",
        ...listed(hidden),
      );
    }
    return { build: false, lines };
  }
  return { build: true, commit: git("rev-parse", "--short=10", "HEAD").trim(), env: releaseEnv(env) };
}

const listed = (paths) => [
  ...paths.slice(0, 20).map((path) => `  ${path}`),
  ...(paths.length > 20 ? [`  … and ${paths.length - 20} more`] : []),
];

/**
 * A release build's environment: no `EXPO_PUBLIC_*` value of the shell at all (Expo writes each into the page's bundle, the debug
 * screens' `EXPO_PUBLIC_SA_DEBUG` among them, so a variable left in a terminal would ship), and no `.env` file of the checkout
 * (`EXPO_NO_DOTENV`: git ignores those files, so the clean check can't see them). A copy; `env` stays as it was.
 */
export function releaseEnv(env) {
  const release = { ...env, EXPO_NO_DOTENV: "1" };
  for (const name of Object.keys(release)) if (name.toUpperCase().startsWith("EXPO_PUBLIC_")) delete release[name];
  return release;
}

/**
 * electron-builder looks for a signing certificate in the user's store when no `CSC_*` variable names one, and signs with any it
 * finds: the installer and the Store package are unsigned on purpose (docs/desktop.md), so the scripts switch that search off.
 */
export const NO_SIGNING_SEARCH = { CSC_IDENTITY_AUTO_DISCOVERY: "false" };

/**
 * The tracked paths `git ls-files -v -z` flags assume-unchanged (a lowercase tag) or skip-worktree (`S`): `git status` doesn't
 * show their changes, so a clean status alone doesn't prove the working tree is the commit.
 */
function hiddenPaths(lsFilesZ) {
  return lsFilesZ
    .split("\0")
    .filter((entry) => entry[1] === " " && (entry[0] === "S" || /[a-z]/.test(entry[0])))
    .map((entry) => entry.slice(2));
}

/** The paths `git status --porcelain -z` lists: anything changed, staged or untracked (ignored files don't count). */
function dirtyPaths(porcelainZ) {
  const paths = [];
  const entries = porcelainZ.split("\0");
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.length < 4) continue;
    paths.push(entry.slice(3));
    // A rename or copy carries its old path as the next entry.
    if (entry[0] === "R" || entry[0] === "C") i++;
  }
  return paths;
}

/** The installer's file name: version and commit, so testers and Philip can tell two builds apart. */
export const installerName = (version, commit) => `Studium-Autopilot-Setup-${version}-${commit}.exe`;

/**
 * What goes into `app.asar` (electron-builder's patterns, relative to `apps/desktop`): the built main process, preload, PDF reader and
 * web export, named one by one. `dist/` is git-ignored and nothing clears it, so anything else lying there (an older build's file, a
 * probe) would be packed with `dist/**`; `expo export` empties `dist/web` itself. No source maps.
 */
const PACKED_FILES = [
  "package.json",
  "dist/main.cjs",
  "dist/preload.cjs",
  "dist/pdfText.cjs",
  "dist/pdfium.wasm",
  "dist/web/**/*",
  "!dist/**/*.map",
];

/**
 * electron-builder's configuration. The workspace packages are bundled into `main.cjs`, so the app has no `node_modules`.
 */
export function builderConfig({ version, commit, icon, include, output }) {
  return {
    appId: APP_ID,
    productName: PRODUCT_NAME,
    copyright: PUBLISHER,
    directories: { output },
    // A copy: electron-builder rewrites the list it is given in place, and `dist.mjs` builds twice.
    files: [...PACKED_FILES],
    // Beside the exe, where Electron's `LICENSES.chromium.html` is.
    extraFiles: [{ from: "dist/LICENSES.pdfium.md", to: "LICENSES.pdfium.md" }],
    // electron-builder takes the Publisher from `author.name`; it normalises a string `author` only in package.json, not here.
    extraMetadata: { name: PACKAGE_NAME, version, author: { name: PUBLISHER } },
    asar: true,
    // electron-builder would otherwise read the git remote and set up a GitHub feed: no update source of any kind.
    publish: null,
    // Nothing native to rebuild: SQLite is Node's own `node:sqlite`.
    npmRebuild: false,
    electronFuses: FUSES,
    win: {
      target: [{ target: "nsis", arch: ["x64"] }],
      icon,
      // Unsigned on purpose for the first testers (docs/desktop.md › Installer); signing waits for Philip's OK.
      signAndEditExecutable: true,
    },
    nsis: {
      oneClick: true,
      perMachine: false,
      createStartMenuShortcut: true,
      createDesktopShortcut: true,
      shortcutName: PRODUCT_NAME,
      // The student's data (%APPDATA%\Studium Autopilot) stays; Documents\Studium Autopilot is never the installer's anyway.
      deleteAppDataOnUninstall: false,
      artifactName: installerName(version, commit),
      // Removes the copy of itself electron-builder's installer leaves for electron-updater (installer.nsh).
      include,
      // The block map serves only differential updates.
      differentialPackage: false,
    },
  };
}

/**
 * The install check's copy of the release (docs/desktop.md): the release's configuration for the same arguments,
 * unpacked into a folder of its own (`win-unpacked`) instead of an installer, so there is nothing to install or pass on. `dist.mjs`
 * packs it from the same export with the main process built as `--check`, the one value it differs in (`src/main/launch.ts`). A
 * new object: electron-builder changes the configuration it is given, so the release's can't be passed to it twice.
 */
export function checkConfig(args, output) {
  const release = builderConfig(args);
  return { ...release, directories: { output }, win: { ...release.win, target: [{ target: "dir", arch: ["x64"] }] } };
}

/**
 * Electron's fuses, flipped in the packaged exe. Off: starting it as plain Node (`ELECTRON_RUN_AS_NODE`), `NODE_OPTIONS`, and
 * `--inspect` (a debugger into the main process, which holds the password vault), and `file://` pages' extra privileges (the
 * page comes from `app://`, never `file://`). On: the app loads only from its `app.asar`, and Electron checks that archive
 * against the hash built into the exe, so a changed `app.asar` doesn't start; cookies encrypted with DPAPI. Left at Electron's
 * default: the browser-process V8 snapshot fuse, which only picks a snapshot file, and the app ships none of its own.
 */
export const FUSES = {
  runAsNode: false,
  enableCookieEncryption: true,
  enableNodeOptionsEnvironmentVariable: false,
  enableNodeCliInspectArguments: false,
  enableEmbeddedAsarIntegrityValidation: true,
  onlyLoadAppFromAsar: true,
  grantFileProtocolExtraPrivileges: false,
};

/** The fuses as `@electron/fuses` names them in a built exe (`FuseV1Options`), each "on" or "off": what the install check expects. */
export const fuseStates = (fuses) =>
  Object.fromEntries(
    Object.entries(fuses).map(([key, on]) => [key[0].toUpperCase() + key.slice(1), on ? "on" : "off"]),
  );
