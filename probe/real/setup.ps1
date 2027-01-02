# Registers the package's folder (developer mode, nothing signed) and watches from now on and after every sign-in.
param([string]$From, [string]$Share)
$d = 'C:\ProgramData\sa-probe'; New-Item -ItemType Directory -Force $d, C:\probe | Out-Null
Copy-Item "$From\*" C:\probe -Recurse -Force; Set-Content "$d\share.txt" $Share
# The app reaches nothing but this PC, and the university's names lead nowhere.
foreach ($exe in 'Studium Autopilot.exe', 'reminders.exe') { New-NetFirewallRule -DisplayName "probe $exe" -Direction Outbound -Program "C:\probe\pkg\app\$exe" -Action Block | Out-Null }
Add-DnsClientNrptRule -Namespace '.uni-tuebingen.de' -NameServers '127.0.0.1'; Clear-DnsClientCache
"university resolves: $([bool](Resolve-DnsName uni-tuebingen.de -Type A -QuickTimeout -ErrorAction SilentlyContinue)) $([bool](Resolve-DnsName www.uni-tuebingen.de -Type A -QuickTimeout -ErrorAction SilentlyContinue))"
$k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'; New-Item -Force $k | Out-Null; Set-ItemProperty $k AllowDevelopmentWithoutDevLicense 1 -Type DWord
Add-AppxPackage -Register C:\probe\pkg\AppxManifest.xml -ErrorAction Stop
Get-AppxPackage *StudiumAutopilot | % PackageFullName
powercfg /change standby-timeout-ac 0; powercfg /change monitor-timeout-ac 0; powercfg /hibernate on; powercfg /a
Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' SaProbe 'powershell -NoProfile -WindowStyle Minimized -ExecutionPolicy Bypass -File C:\probe\watch.ps1'
if ($Share -like '\\*') { tzutil /s UTC; Set-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\TimeZoneInformation' RealTimeIsUniversal 1 -Type DWord; Start-Service w32time -ErrorAction SilentlyContinue; w32tm /resync /force | Out-Null; Start-Sleep 5 }
Start-Process powershell -WindowStyle Minimized -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File C:\probe\watch.ps1'
"ready $((Get-Date).ToUniversalTime().ToString('HH:mm:ss')) UTC"
