# Round 8: our four widgets with the demo's cards, light.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
Clear-Desk
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
Copy-Item "$Probe\real\package\cards.json" C:\real\cards.json -Force; $p = Get-AppxPackage Probe.Real; Invoke-CommandInDesktopPackage -PackageFamilyName $p.PackageFamilyName -AppId App -Command 'C:\real\app\app.exe' -Args 'write C:\real\cards.json'; Start-Sleep 1
Up; Press '^Close$' (Board); Start-Sleep 1
foreach ($page in 4, 3, 2, 1) { Up; Wheel 150 500 20; Click 255 135; Start-Sleep 3; Press '^Studium Autopilot$' (Board); Start-Sleep 1; Press "^Page $page$" (Board); Start-Sleep 1; if ($page -eq 2) { Shot '1-picker' }; Press '^Pin$' (Board); Start-Sleep 2 }
Start-Sleep 2; Wheel 150 500 20; Shot '2-top'; foreach ($i in 1..4) { Wheel 150 500 -3; Shot "3-down$i" }
Get-Process widgets -ErrorAction SilentlyContinue | % { "$($_.Path) $([int]($_.WorkingSet64/1MB)) MB" }
foreach ($l in 'Application') { Get-WinEvent -FilterHashtable @{ LogName = $l; Level = 2; StartTime = (Get-Date).AddMinutes(-2) } -ErrorAction SilentlyContinue | Select-Object -First 4 | % { "$($_.ProviderName) $($_.Message.Substring(0, [Math]::Min(500, $_.Message.Length)))" } }
