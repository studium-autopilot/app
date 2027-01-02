# Store package, round 4: through the first steps of the app.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"; function App { [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all) | ? { $_.Current.Name -match 'Studium Autopilot' } | Select-Object -First 1 }
$b = Board; if ($b -and $b.Current.BoundingRectangle.Y -ge 0 -and $b.Current.BoundingRectangle.Y -lt 100) { Keys 0x5B, 0x57; Start-Sleep 2 }; Clear-Desk; Click 760 15; Start-Sleep 2
[void](Names (App)); Start-Sleep 3; Shot '1'; Names (App) | Select-Object -First 30
Press "^Los geht" (App); Start-Sleep 3; Shot '2'; '== step 2'; Names (App) | Select-Object -First 60
