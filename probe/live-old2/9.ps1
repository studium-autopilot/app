# Round 9: the same settings with the region Germany; the large size in the board.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Settings { foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all)) { if ($w.Current.Name -match 'Settings') { return $w } } }
"region $((Get-WinHomeLocation).GeoId)"; Set-WinHomeLocation -GeoId 94; "region $((Get-WinHomeLocation).GeoId)"
Get-Process SystemSettings, explorer -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 6
Start-Process 'ms-settings:lockscreen'; Start-Sleep 7
$w = Settings; $w.GetCurrentPattern([Windows.Automation.WindowPattern]::Pattern).SetWindowVisualState('Maximized'); Start-Sleep 2; Wheel 800 550 -4; Start-Sleep 1; Shot '1-settings'
Names $w | ? { $_ -notmatch 'ListItem .* 16,' } | Select-Object -First 60
Get-Process SystemSettings -ErrorAction SilentlyContinue | Stop-Process -Force; Clear-Desk
Keys 0x5B, 0x57; Start-Sleep 7; Click 249 431; Start-Sleep 2; Click 285 498; Start-Sleep 4; Shot '2-large'; Log | Select-Object -Last 4
