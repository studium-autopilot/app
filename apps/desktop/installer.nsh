; The Windows installer's own steps (docs/desktop.md › Installer), included by electron-builder's NSIS script.
;
; electron-builder's installer always copies itself (about 120 MB) to %LOCALAPPDATA%\<name>-updater\installer.exe, where
; electron-updater would look for it. The app has no updater, and electron-builder's uninstaller leaves that copy behind, so it
; goes right after the install and again at uninstall. RMDir without /r removes the folder only once it is empty. The folder is
; named after the package name `installer.mjs` gives the app (`installer.test.mjs` checks that they agree).

!macro removeInstallerCopy
  Delete "$LOCALAPPDATA\studium-autopilot-updater\installer.exe"
  RMDir "$LOCALAPPDATA\studium-autopilot-updater"
!macroend

!macro customInstall
  !insertmacro removeInstallerCopy
!macroend

!macro customUnInstall
  !insertmacro removeInstallerCopy
!macroend
