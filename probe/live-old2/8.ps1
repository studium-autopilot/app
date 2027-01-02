# Round 8: which widgets do the lock screen's settings offer? "Klein Kontrolle" is the only one of ours with a small size.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Settings { foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all)) { if ($w.Current.Name -match 'Settings') { return $w } } }
Start-Sleep 5; Start-Process 'ms-settings:lockscreen'; Start-Sleep 7; Clear-Desk; $w = Settings
$w.GetCurrentPattern([Windows.Automation.WindowPattern]::Pattern).SetWindowVisualState('Maximized'); Start-Sleep 2
Wheel 800 550 -15; Start-Sleep 1; Shot '1-settings'; Names (Settings) | ? { $_ -match 'idget|Add|status|Weather|Klein|Probe' }
Press 'Add widget|Add a widget|Add widgets' (Settings); Start-Sleep 5; Shot '2-add'; Names (Settings) | ? { $_ -notmatch 'ListItem .*64,' } | Select-Object -First 70
Log | Select-Object -Last 3
