# Round 10: which apps the lock screen's status offers.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function Settings { foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all)) { if ($w.Current.Name -match 'Settings') { return $w } } }
if (Board) { Keys 0x5B, 0x57; Start-Sleep 2 }; Start-Process 'ms-settings:lockscreen'; Start-Sleep 7; $w = Settings
foreach ($e in Elements $w) { if ($e.Current.Name -match 'tile status') { $e.GetCurrentPattern([Windows.Automation.ExpandCollapsePattern]::Pattern).Expand(); Start-Sleep 2; Names $e; break } }; Shot '1-status'
