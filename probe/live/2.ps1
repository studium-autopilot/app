# Round 2: what Windows itself records is switched on, a control that the capture sees a word, then the board without our widgets.
param([string]$Out, [string]$Probe)
$ProgressPreference = 'SilentlyContinue'; New-Item -ItemType Directory -Force C:\net | Out-Null; 'x' | Set-Content C:\net\hold
Copy-Item "$Probe\net\*" C:\net -Force; Copy-Item $Probe C:\net\probe -Recurse -Force; . "$Probe\boardlib.ps1"
'== admin: ' + ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')
& certutil.exe -addstore Root \\host.lan\Data\in\mitm.cer | Select-Object -Last 2
'== diagnostic data as the image sets it, then everything allowed'; $a = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DataCollection', 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\DataCollection'
foreach ($k in $a) { "  $k $((Get-ItemProperty $k -ErrorAction SilentlyContinue).AllowTelemetry)"; if (-not (Test-Path $k)) { New-Item -Force $k | Out-Null }; Set-ItemProperty $k AllowTelemetry 3 -Type DWord; Set-ItemProperty $k MaxTelemetryAllowed 3 -Type DWord }
"  DiagTrack: $((Get-Service DiagTrack -ErrorAction SilentlyContinue).Status) $((Get-Service DiagTrack -ErrorAction SilentlyContinue).StartType)"
$t = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Diagnostics\DiagTrack\EventTranscriptKey'; if (-not (Test-Path $t)) { New-Item -Force $t | Out-Null }; Set-ItemProperty $t EnableEventTranscript 1 -Type DWord
Set-Service DiagTrack -StartupType Automatic; Restart-Service DiagTrack -Force; "  DiagTrack: $((Get-Service DiagTrack).Status)"
& auditpol.exe /set '/subcategory:{0CCE9226-69AE-11D9-BED3-505054503030}' /success:enable; & wevtutil.exe sl Security /ms:536870912
'== control: a word sent on purpose'; $b = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('zz Nebelkrokodil zz'))
try { (Invoke-WebRequest 'https://example.com/?control=Quarzlibelle' -UseBasicParsing).StatusCode } catch { "$_" }; try { (Invoke-WebRequest https://example.com/control -Method Post -Body "x=$b" -UseBasicParsing).StatusCode } catch { "$_" }
Get-Process Widgets, WidgetService, msedgewebview2 -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2
$who = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Highest; $set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -ExecutionTimeLimit 0
Register-ScheduledTask -TaskName drive -Principal $who -Settings $set -Force -Action (New-ScheduledTaskAction -Execute cmd.exe -Argument '/c powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File C:\net\drive.ps1 > C:\net\drive.log 2>&1') | Out-Null; Start-ScheduledTask drive
Add-Content C:\net\marks.txt "$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) board without ours"; Remove-Item C:\net\hold; Start-Sleep 50; Shot '1-baseline'
'== transcript'; Get-ChildItem C:\ProgramData\Microsoft\Diagnosis -Recurse -ErrorAction SilentlyContinue | ? { $_.Name -match 'Transcript' } | % { "  $($_.FullName) $($_.Length)" }; Get-Content C:\net\marks.txt, C:\net\drive.log
