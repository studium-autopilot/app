# Round 15: the program with Microsoft's own types, the package-level entry, and nothing else of the earlier package.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
Get-AppxPackage Probe.Real | Remove-AppxPackage; Get-Process widgets, WidgetService -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 1; Remove-Item C:\ProgramData\sa-probe\real.log -ErrorAction SilentlyContinue
& "$Probe\real\install.ps1" -Probe $Probe -Source debug2 -Manifest "$Probe\real\classes.xml"
Clear-Desk; Up; Start-Sleep 3; foreach ($page in 1, 2, 3, 4) { Up; Wheel 150 500 20; Click 255 135; Start-Sleep 3; Press '^Studium Autopilot$' (Board); Start-Sleep 1; Press "^Page $page$" (Board); Start-Sleep 1; Press '^Pin$' (Board); Start-Sleep 2 }
Press '^Close$' (Board); Start-Sleep 3; Wheel 150 500 20; Shot '2-top'; foreach ($i in 1..4) { Wheel 150 500 -3; Shot "3-down$i" }
Get-Content C:\ProgramData\sa-probe\real.log | Select-Object -Last 40 | % { $_.Substring(0, [Math]::Min(600, $_.Length)) }
