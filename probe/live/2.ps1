# Round 2: the film tool, the news off, a Monday in the semester, the four widgets pinned.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; [Net.ServicePointManager]::SecurityProtocol = 'Tls12'; $ProgressPreference = 'SilentlyContinue'; Invoke-WebRequest 'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip' -OutFile C:\ff.zip -UseBasicParsing; New-Item -ItemType Directory -Force C:\ff | Out-Null; & tar.exe -xf C:\ff.zip -C C:\ff --strip-components=1
& auditpol.exe /set /subcategory:'{0CCE922B-69AE-11D9-BED3-505054503030}' /success:enable | Out-Null; New-Item -Force 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Audit' | Out-Null; Set-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System\Audit' ProcessCreationIncludeCmdLine_Enabled 1 -Type DWord
(New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep 2; Up; Start-Sleep 3; Click 965 54; Start-Sleep 4; Shot '1-settings'; Click 510 955; Start-Sleep 4; Click 730 489; Start-Sleep 3; Click 408 782; Start-Sleep 6
Set-Date '2026-11-16 09:40' | Out-Null; "$(Get-Date)"; Get-Process Widgets, WidgetService -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 3
foreach ($page in 4, 3, 2, 1) { Up; Start-Sleep 2; Click 523 53; Start-Sleep 4; Press '^Studium Autopilot$' (Board); Start-Sleep 2; Press "^Page $page$" (Board); Start-Sleep 1; if ($page -ne 2) { Shot "2-picker-$page" }; Press '^Pin$' (Board); Start-Sleep 2 }
Up; Start-Sleep 2; Shot '3-pinned'; Down
