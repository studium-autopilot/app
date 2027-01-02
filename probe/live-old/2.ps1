# Round 2: what the windows are, and the picker by position.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all)) { "$((Get-Process -Id $w.Current.ProcessId).ProcessName) '$($w.Current.Name)' $($w.Current.ClassName) $($w.Current.BoundingRectangle)" }
Shot '0-now'
Click 255 150; Start-Sleep 6; Shot '1-picker'; Names | Select-Object -First 60
Start-Sleep 6; Shot '2-picker-later'; Log
Get-Process | ? { $_.Name -match 'widget' } | % { "$($_.Name) $($_.Id) $([int]($_.WorkingSet64/1MB)) MB private $([int]($_.PrivateMemorySize64/1MB)) MB" }
