# Round 9: the row alone, then pressed.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; $p = Get-AppxPackage *StudiumAutopilot*; (New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep 2; Start-Process 'studiumautopilot://einstellungen/darstellung'; Start-Sleep 5; Shot '1-old-board'; Press '^Widget-Board' (App); Start-Sleep 12; "front: $([Fg]::Title())"; Shot '2-pressed'
