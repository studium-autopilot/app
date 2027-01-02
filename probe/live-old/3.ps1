# Round 3: the picker by position, the board opened in the same round.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
Keys 0x1B; Clear-Desk; Keys 0x5B, 0x57; Start-Sleep 5; Shot '0-board'
foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all)) { "$((Get-Process -Id $w.Current.ProcessId).ProcessName) '$($w.Current.Name)' $($w.Current.ClassName) $($w.Current.BoundingRectangle)" }
Click 255 150; Start-Sleep 4; Shot '1-picker'; Names | Select-Object -First 70
Start-Sleep 4; Shot '2-picker'; Log
