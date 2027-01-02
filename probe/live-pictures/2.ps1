# Pictures, round 2: a Monday in the semester, the newest package, its four widgets pinned.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; Stop-Service w32time -ErrorAction SilentlyContinue; & tzutil.exe /s 'W. Europe Standard Time'; Set-Date '2026-11-16 08:30' | Out-Null; "$(Get-Date)"; "screen $([Disp]::Set(1920, 1440))"
$k = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'; New-Item -Force $k | Out-Null; Set-ItemProperty $k AllowDevelopmentWithoutDevLicense 1 -Type DWord
& robocopy.exe \\host.lan\Data\in\store C:\store /E /NFL /NDL /NJH /NP | Select-Object -Last 1; Remove-Item C:\store\AppxBlockMap.xml, 'C:\store\`[Content_Types`].xml' -ErrorAction SilentlyContinue
try { Add-AppxPackage -Register C:\store\AppxManifest.xml -ErrorAction Stop } catch { "$_" }; $p = Get-AppxPackage *StudiumAutopilot*; "$($p.PackageFullName) $($p.Status)"
Get-Process Widgets, WidgetService -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 3; Clear-Desk
foreach ($page in 4, 3, 2, 1) { Up; Wheel 150 700 30; Start-Sleep 2; Click 315 166; Start-Sleep 4; Press '^Studium Autopilot$' (Board); Start-Sleep 2; Press "^Page $page$" (Board); Start-Sleep 1; if ($page -eq 1) { Shot '1-picker' }; Press '^Pin$' (Board); Start-Sleep 2 }
Up; Start-Sleep 2; Shot '2-pinned'; Down; Start-Process "shell:AppsFolder\$($p.PackageFamilyName)!StudiumAutopilot"; Start-Sleep 10; Shot '3-app'
