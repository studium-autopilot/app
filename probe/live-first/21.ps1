# Round 21: the captures start, with a control that they see a word; then the board runs without our widgets.
param([string]$Out, [string]$Probe)
$ProgressPreference = 'SilentlyContinue'; New-Item -ItemType Directory -Force C:\net, C:\net\m | Out-Null; 'x' | Set-Content C:\net\hold
Copy-Item "$Probe\net\*" C:\net -Force; Copy-Item $Probe C:\net\probe -Recurse -Force; . "$Probe\boardlib.ps1"
'== admin: ' + ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')
& curl.exe -sSL -o C:\net\m.zip https://downloads.mitmproxy.org/12.3.2/mitmproxy-12.3.2-windows-x86_64.zip; & tar.exe -xf C:\net\m.zip -C C:\net\m; "mitmdump $((Get-Item C:\net\m\mitmdump.exe).Length)"
'== diagnostic data as the image sets it, then everything allowed'; $a = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DataCollection', 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\DataCollection'
foreach ($k in $a) { "  $k $((Get-ItemProperty $k -ErrorAction SilentlyContinue).AllowTelemetry)"; New-Item -Force $k -ErrorAction SilentlyContinue | Out-Null; Set-ItemProperty $k AllowTelemetry 3 -Type DWord; Set-ItemProperty $k MaxTelemetryAllowed 3 -Type DWord }
"  DiagTrack: $((Get-Service DiagTrack).Status) $((Get-Service DiagTrack).StartType)"
$t = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Diagnostics\DiagTrack\EventTranscriptKey'; New-Item -Force $t | Out-Null; Set-ItemProperty $t EnableEventTranscript 1 -Type DWord
Set-Service DiagTrack -StartupType Automatic; Restart-Service DiagTrack -Force; "  DiagTrack: $((Get-Service DiagTrack).Status)"
& auditpol.exe /set '/subcategory:{0CCE9226-69AE-11D9-BED3-505054503030}' /success:enable; & wevtutil.exe sl Security /ms:536870912
New-NetFirewallRule -DisplayName 'no quic' -Direction Outbound -Protocol UDP -RemotePort 443 -Action Block | Out-Null
$c = Start-Process C:\net\m\mitmdump.exe '--set confdir=C:\net\ca --listen-port 8999' -WindowStyle Hidden -PassThru; foreach ($i in 1..20) { if (Test-Path C:\net\ca\mitmproxy-ca-cert.cer) { break }; Start-Sleep 1 }; Stop-Process -Id $c.Id -Force; & certutil.exe -addstore Root C:\net\ca\mitmproxy-ca-cert.cer | Select-Object -Last 2
Get-AppxPackage Probe.* | Remove-AppxPackage
$who = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Highest; $set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -ExecutionTimeLimit 0
function Detached($n, $line) { Register-ScheduledTask -TaskName $n -Principal $who -Settings $set -Force -Action (New-ScheduledTaskAction -Execute cmd.exe -Argument "/c $line") | Out-Null; Start-ScheduledTask $n }
Detached tap 'C:\net\m\mitmdump.exe --mode local --set confdir=C:\net\ca --set show_ignored_hosts=true -s C:\net\tap.py > C:\net\tap.log 2>&1'; Start-Sleep 12
'== control: a word sent on purpose'; $b = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('zz Nebelkrokodil zz'))
try { (Invoke-WebRequest 'https://example.com/?control=Quarzlibelle' -UseBasicParsing).StatusCode } catch { "$_" }; try { (Invoke-WebRequest https://example.com/control -Method Post -Body "x=$b" -UseBasicParsing).StatusCode } catch { "$_" }
Get-Process Widgets, WidgetService, msedgewebview2 -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2
Detached drive 'powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File C:\net\drive.ps1 > C:\net\drive.log 2>&1'
Add-Content C:\net\marks.txt "$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) board without ours"; Remove-Item C:\net\hold; Start-Sleep 35; Shot '1-baseline'
'== tap'; Get-Content C:\net\tap.log | Select-Object -First 30 | % { $_.Substring(0, [Math]::Min(200, $_.Length)) }; '== seen so far'
Get-Content C:\net\flows.jsonl | ConvertFrom-Json | % { "  $($_.kind) $($_.host) $($_.size) $($_.why) $($_.hits -join ', ')" } | Group-Object | % { "$($_.Count) $($_.Name)" } | Select-Object -First 60
'== transcript'; Get-ChildItem C:\ProgramData\Microsoft\Diagnosis -Recurse -ErrorAction SilentlyContinue | ? { $_.Name -match 'Transcript' } | % { "  $($_.FullName) $($_.Length)" }; Get-Content C:\net\marks.txt, C:\net\drive.log
