# Store package, round 6: the demo's login, its cards in the board, a tap, the program's end.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"; function App { [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all) | ? { $_.Current.Name -match 'Studium Autopilot' } | Select-Object -First 1 }
$p = Get-AppxPackage *StudiumAutopilot*; $file = "$env:LOCALAPPDATA\Packages\$($p.PackageFamilyName)\LocalCache\Roaming\Studium Autopilot\data\windows-widgets.json"
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -ge 0 -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
"file before: $((Get-Item $file).Length)"; Press '^Benutzername$' (App); [Windows.Forms.SendKeys]::SendWait('demo'); Press '^Passwort$' (App); [Windows.Forms.SendKeys]::SendWait('demo'); Start-Sleep 1; Press '^Verbinden$' (App); Start-Sleep 20; Shot '1-app'; (Names (App)) -match 'Button|Text' | Select-Object -First 20
"file after: $((Get-Item $file).Length) $((Get-Item $file).LastWriteTime)"; Copy-Item $file $Out; Up; Start-Sleep 5; Shot '2-board'; Wheel 190 700 -12; Start-Sleep 2; Shot '3-board-below'; Wheel 190 700 30
Start-Sleep 1; Click 150 250; Start-Sleep 5; Shot '4-tapped'; (Names (App)) -match 'Text|TabItem' | Select-Object -First 8
Keys 0x5B, 0x57; Start-Sleep 1; Shot '5'; Start-Sleep 45; "our program after the board closed: $(@(Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\store*' }).Count)"
