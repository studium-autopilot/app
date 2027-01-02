# Round 6: our program gone, the board opened again (does Windows start it?), dark, large.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
function List { foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all)) { "  $((Get-Process -Id $w.Current.ProcessId).ProcessName) '$($w.Current.Name)' $($w.Current.BoundingRectangle) off $($w.Current.IsOffscreen)" } }
Get-Process SystemSettings -ErrorAction SilentlyContinue | Stop-Process -Force
Get-Process widgets | ? { $_.Path -like 'C:\fx*' } | Stop-Process -Force; Clear-Desk; 'closed?'; List; Shot '1-before'
Keys 0x5B, 0x57; Start-Sleep 6; 'after Win+W'; List; Shot '2-after'; Log | Select-Object -Last 8; '--'
Keys 0x5B, 0x57; Start-Sleep 4; Shot '3-again'; Log | Select-Object -Last 4
Click 249 431; Start-Sleep 2; Click 285 498; Start-Sleep 3; Shot '4-large'; Log | Select-Object -Last 4
