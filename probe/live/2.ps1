# Store package, round 2: the real package, registered; its program and its widgets before the app ever ran.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"; function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
New-Item -Force 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock' | Out-Null; Set-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock' AllowDevelopmentWithoutDevLicense 1 -Type DWord
& robocopy.exe \\host.lan\Data\in\store C:\store /E /NFL /NDL /NJH /NP | Select-Object -Last 4; Remove-Item C:\store\AppxBlockMap.xml, 'C:\store\`[Content_Types`].xml' -ErrorAction SilentlyContinue
try { Add-AppxPackage -Register C:\store\AppxManifest.xml -ErrorAction Stop } catch { "$_" }; $p = Get-AppxPackage *StudiumAutopilot*; "$($p.PackageFullName) $($p.Status)"
Get-Process Widgets, WidgetService -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 3; Clear-Desk; Up; Start-Sleep 4; Click 255 135; Start-Sleep 4; Press '^Studium Autopilot$' (Board); Start-Sleep 2; Shot '1-picker'; (Names (Board)) -match 'ListItem|Page|Button' | Select-Object -First 25
foreach ($page in 1, 2, 3, 4) { if ($page -gt 1) { Up; Wheel 150 500 20; Click 255 135; Start-Sleep 3; Press '^Studium Autopilot$' (Board); Start-Sleep 1 }; Press "^Page $page$" (Board); Start-Sleep 1; if ($page -eq 3) { Shot '2-picker-week' }; Press '^Pin$' (Board); Start-Sleep 2 }
Up; Start-Sleep 2; Shot '3-before-first-start'; Get-Process widgets -ErrorAction SilentlyContinue | % { "runs $($_.Path)" }
'== the app itself'; Start-Process "shell:AppsFolder\$($p.PackageFamilyName)!StudiumAutopilot"; Start-Sleep 12; Shot '4-app'; Get-Process 'Studium Autopilot' -ErrorAction SilentlyContinue | Measure-Object | % { "$($_.Count) processes" }
Get-ChildItem "$env:LOCALAPPDATA\Packages\$($p.PackageFamilyName)\LocalCache\Roaming\Studium Autopilot\data" -ErrorAction SilentlyContinue | % { "  $($_.Name) $($_.Length)" }
