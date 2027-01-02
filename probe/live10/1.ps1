param([string]$Out, [string]$Probe)
. "$Probe\share.ps1"; Signed-In; "screen $([Disp]::Set(1920, 1440))"; Clear-Desk; & tzutil.exe /s 'W. Europe Standard Time'
$v = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'; "$($v.ProductName) $($v.DisplayVersion) $($v.CurrentBuild).$($v.UBR)"
New-Item -ItemType Directory -Force C:\t, C:\t\bare | Out-Null; & icacls.exe C:\t /grant '*S-1-15-2-1:(OI)(CI)F' | Out-Null; Shot '0-desktop'
Install; & robocopy.exe \\host.lan\Data\in\pkg\recv C:\recv /E /NFL /NDL /NJH /NP | Select-Object -Last 1; try { Add-AppxPackage -Register C:\recv\AppxManifest.xml -ErrorAction Stop } catch { "$_" }; "receiver $((Get-AppxPackage Probe.Receiver).Status)"
Copy-Item C:\store\app\reminders.exe C:\t\bare\; Start-App; foreach ($i in 1..30) { if (Has 'Studiengang suchen') { break }; Press '^Los geht' (App); Start-Sleep 3 }; Steps; Start-Sleep 12; Shot '1-app'
Start-Process 'studiumautopilot://unterlagen'; Start-Sleep 4; Shot '2-documents'; Names (App); "files:"; Get-ChildItem "$([Environment]::GetFolderPath('MyDocuments'))\Studium Autopilot" -Recurse -File -ErrorAction SilentlyContinue | % { "$($_.FullName) $($_.Length)" }
. "$Probe\uac.ps1"; Carry-Build; "carry: $(Test-Path C:\t\carry.exe)"; Close-App; Restart-WithUac
