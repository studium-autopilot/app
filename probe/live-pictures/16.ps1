# Round 16: the news really off.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; (New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep 2; Up; Start-Sleep 2; Click 965 54; Start-Sleep 4; Click 510 955; Start-Sleep 4; Click 730 489; Start-Sleep 3; Click 408 782; Start-Sleep 8; Shot '1-off'; Up; Start-Sleep 5; Shot '2-board'; (Board).Current.BoundingRectangle; Names (Board) | Select-Object -First 30; Wheel 190 1000 -6; Start-Sleep 3; Shot '3-below'; Wheel 190 1000 30
