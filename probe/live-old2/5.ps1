# Round 5: the board closed for 30 s: does our program end, and come back? Then the lock screen's settings and the exact Windows.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
Show-Board; Start-Sleep 1; Keys 0x5B, 0x57; Start-Sleep 30
"running after 30 s: $(@(Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\fx*' }).Count)"; Log | Select-Object -Last 8; '--'
Show-Board; Start-Sleep 4; Shot '1-again'; Log | Select-Object -Last 6
Get-Process widgets | ? { $_.Path -like 'C:\fx*' } | % { "provider $([int]($_.WorkingSet64/1MB)) MB private $([int]($_.PrivateMemorySize64/1MB)) MB cpu $($_.TotalProcessorTime.TotalMilliseconds) ms" }
$v = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'; "Windows $($v.DisplayVersion) $($v.CurrentBuild).$($v.UBR)"
Keys 0x5B, 0x57; Start-Process 'ms-settings:lockscreen'; Start-Sleep 8; Shot '2-lockscreen'
foreach ($w in [Windows.Automation.AutomationElement]::RootElement.FindAll('Children', $all)) { if ($w.Current.Name -match 'Settings') { Names $w | Select-Object -First 50 } }
