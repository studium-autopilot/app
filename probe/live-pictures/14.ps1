# Round 14: the news off.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; Up; Start-Sleep 2; Click 965 54; Start-Sleep 4; Click 510 955; Start-Sleep 4; Shot '1-feeds'; Names (Board) | Select-Object -First 40
