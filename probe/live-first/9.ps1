# Round 9: the same program with Microsoft's metadata file in the package's root, and no package-level entry.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
Clear-Desk
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 4 } }
Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-DistributedCOM'; StartTime = (Get-Date).AddMinutes(-15) } -ErrorAction SilentlyContinue | Select-Object -First 3 | % { $_.Message.Substring(0, [Math]::Min(300, $_.Message.Length)) }
Get-Process widgets, WidgetService -ErrorAction SilentlyContinue | Stop-Process -Force
& tar.exe -xf C:\w.zip -C C:\real --strip-components=1 metadata/Microsoft.Windows.Widgets.winmd; (Get-ChildItem C:\real).Name -join ' '
Get-AppxPackage Probe.Real | Remove-AppxPackage; & "$Probe\real\install.ps1" -Probe $Probe
Up; foreach ($page in 4, 3, 2, 1) { Up; Wheel 150 500 20; Click 255 135; Start-Sleep 3; Press '^Studium Autopilot$' (Board); Start-Sleep 1; Press "^Page $page$" (Board); Start-Sleep 1; Press '^Pin$' (Board); Start-Sleep 2 }
Start-Sleep 3; Wheel 150 500 20; Shot '2-top'; foreach ($i in 1..4) { Wheel 150 500 -3; Shot "3-down$i" }
Get-Process widgets -ErrorAction SilentlyContinue | % { "$($_.Path) $([int]($_.WorkingSet64/1MB)) MB" }
Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Level = 2; StartTime = (Get-Date).AddMinutes(-3) } -ErrorAction SilentlyContinue | Select-Object -First 3 | % { "$($_.ProviderName) $($_.Message.Substring(0, [Math]::Min(500, $_.Message.Length)))" }
