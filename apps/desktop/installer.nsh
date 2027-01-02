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

; Links to the app (`studiumautopilot://…`) for this user only. Nothing else may follow the link in the command: `src/main/launch.ts`
; takes a link alone. The Store package has its own entry (`store.mjs`).
!macro customInstall
  !insertmacro removeInstallerCopy
  WriteRegStr HKCU "Software\Classes\studiumautopilot" "" "URL:Studium Autopilot"
  WriteRegStr HKCU "Software\Classes\studiumautopilot" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\studiumautopilot\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
!macroend

!macro customUnInstall
  !insertmacro removeInstallerCopy
  DeleteRegKey HKCU "Software\Classes\studiumautopilot"
!macroend
