# Round 11: control. The earlier program that worked, and ours with everything its package had, side by side.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
function Who { Get-CimInstance Win32_Process | ? { $_.Name -match '^widget' } | % { "  $($_.Name) $($_.ProcessId) $($_.ExecutablePath)" } }
& powershell -NoProfile -ExecutionPolicy Bypass -File "$Probe\fx\build.ps1" -Out C:\fx\app; New-Item -ItemType Directory -Force C:\fx\Public | Out-Null
Copy-Item "$env:TEMP\w\metadata\Microsoft.Windows.Widgets.winmd" C:\fx; Copy-Item "$Probe\live\package\*" C:\fx -Recurse -Force; Copy-Item C:\fx\app\widgets.exe C:\fx\app\tool.exe
Add-AppxPackage -Register C:\fx\AppxManifest.xml; $p = Get-AppxPackage Probe.Widgets; "$($p.PackageFullName) $($p.Status)"
Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId App -Command C:\fx\app\widgets.exe -Args 'write C:\fx\entries.json'
Get-AppxPackage Probe.Real | Remove-AppxPackage; Get-Process widgets | ? { $_.Path -like 'C:\real*' } | Stop-Process -Force
& "$Probe\real\install.ps1" -Probe $Probe | Out-Null; Get-AppxPackage Probe.Real | Remove-AppxPackage
$x = (Get-Content "$Probe\real\package\AppxManifest.xml" -Raw -Encoding UTF8); $y = Get-Content "$Probe\live\package\AppxManifest.xml" -Raw -Encoding UTF8
$x = $x.Replace('Id="widgets">', 'Id="widgets" PublicFolder="Public">').Replace('</Screenshots></ThemeResources>', '</Screenshots><DarkMode /><LightMode /></ThemeResources>').Replace('</Applications></Package>', '</Applications>' + $y.Substring($y.IndexOf('</Applications>') + 15))
New-Item -ItemType Directory -Force C:\real\Public | Out-Null; [IO.File]::WriteAllText('C:\real\AppxManifest.xml', $x); Add-AppxPackage -Register C:\real\AppxManifest.xml; $q = Get-AppxPackage Probe.Real; "$($q.PackageFullName) $($q.Status)"
Invoke-CommandInDesktopPackage -PackageFamilyName $q.PackageFamilyName -AppId App -Command C:\real\app\app.exe -Args 'write C:\real\cards.json'
Get-Process Widgets, WidgetService -ErrorAction SilentlyContinue | ? { $_.Path -notlike 'C:\*real*' } | Stop-Process -Force; Start-Sleep 3; Clear-Desk; Up; Start-Sleep 4
foreach ($name in 'Widget Probe', 'Studium Autopilot') { Up; Wheel 150 500 20; Click 255 135; Start-Sleep 4; Press "^$name$" (Board); Start-Sleep 1; Press '^Page 1$' (Board); Start-Sleep 1; Press '^Pin$' (Board); Start-Sleep 4; $name; Who }
Wheel 150 500 20; Shot '1-top'; Wheel 150 500 -3; Shot '2-below'; Log | Select-Object -Last 12
