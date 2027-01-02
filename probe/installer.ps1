. $PSScriptRoot\common.ps1
pnpm --filter '@studium-autopilot/desktop' run dist; Check 'dist' ($LASTEXITCODE -eq 0)
node apps/desktop/scripts/install-check.mjs 2>&1 | Tee-Object out\install-check.txt; Check 'the repo''s install check' ($LASTEXITCODE -eq 0)
$setup = (Get-ChildItem artifacts\desktop\*.exe)[0].FullName; Start-Process $setup '/S' -Wait
Say "registered: $((Get-ItemProperty 'HKCU:\Software\Classes\studiumautopilot\shell\open\command').'(default)')"
CheckLinks
# The screens, on the install check's copy (the release but for the one value that lets it take a demo profile).
$exe = "$PWD\artifacts\desktop-check\win-unpacked\Studium Autopilot.exe"
Set-ItemProperty 'HKCU:\Software\Classes\studiumautopilot\shell\open\command' '(default)' "`"$exe`" `"--sa-profile=$env:TEMP\links`" `"--sa-query=?saDemo=1&saDate=2026-11-16`" `"--remote-debugging-port=9444`" `"%1`""
$env:CHECK_EXE = $exe; node probe/pages.mjs; Check 'pages by link' ($LASTEXITCODE -eq 0)
StopApp; Done
