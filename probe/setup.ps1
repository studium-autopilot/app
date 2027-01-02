# Registers the probe's folder as a package (developer mode, nothing signed), watches from now on and after every sign-in, and starts it once.
param([string]$From, [string]$Share = '')
$d = 'C:\ProgramData\sa-probe'; New-Item -ItemType Directory -Force $d, C:\probe | Out-Null
Copy-Item "$From\*" C:\probe -Recurse -Force; Set-Content "$d\share.txt" $Share
& powershell -NoProfile -ExecutionPolicy Bypass -File C:\probe\build.ps1; Copy-Item C:\probe\reminders.exe, C:\probe\share.exe C:\probe\pkg\app\
$k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'; New-Item -Force $k | Out-Null; Set-ItemProperty $k AllowDevelopmentWithoutDevLicense 1 -Type DWord
Add-AppxPackage -Register C:\probe\pkg\AppxManifest.xml -ErrorAction Stop
Get-AppxPackage Probe.ClosedReminders | Select-Object -ExpandProperty PackageFullName
powercfg /change standby-timeout-ac 0; powercfg /change monitor-timeout-ac 0
Set-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' SaProbe 'powershell -NoProfile -WindowStyle Minimized -ExecutionPolicy Bypass -File C:\probe\watch.ps1'
# The virtual machine's clock runs in UTC; with another time zone Windows jumps by hours at the next start.
if ($Share) { tzutil /s UTC; Set-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\TimeZoneInformation' RealTimeIsUniversal 1 -Type DWord; Start-Service w32time -ErrorAction SilentlyContinue; w32tm /resync /force | Out-Null; Start-Sleep 5; "clock $((Get-Date).ToUniversalTime().ToString('HH:mm:ss')) UTC" }
Copy-Item "$From\plan.json" "$d\plan.json"
Start-Process explorer.exe "shell:AppsFolder\$((Get-AppxPackage Probe.ClosedReminders).PackageFamilyName)!App"
Start-Process powershell -WindowStyle Minimized -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File C:\probe\watch.ps1'
