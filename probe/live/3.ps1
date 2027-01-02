# Round 3: does the app itself hand its cards over with the board closed, and is the board right at its next opening?
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; "$(Get-Date)"; $p = Get-AppxPackage *StudiumAutopilot*; Down; $from = Get-Date; Start-App; Start-Sleep 8; Shot '1-app'; Copy-Item $file $Out; '== started'; Starts $from
Keys 0x5B, 0x57; Start-Sleep 2; Shot '2-first-opening'; Start-Sleep 6; [void][Probe.Mouse]::SetCursorPos(1500, 1200); Start-Sleep 1; Shot '3-light'; Down; '== all starts'; Starts $from
Start-Process 'studiumautopilot://einstellungen/darstellung'; Start-Sleep 5; Shot '4-ready-row'; Start-Process 'studiumautopilot://'; Start-Sleep 3
