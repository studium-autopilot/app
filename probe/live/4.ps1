# Round 4: first steps and the demo's login with the board closed: does the app hand its cards over, is the board right at its next opening?
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; "$(Get-Date)"; $p = Get-AppxPackage *StudiumAutopilot*; Down; $from = Get-Date; if (-not (App)) { Start-App }; foreach ($i in 1..20) { if (App) { break }; Start-Sleep 1 }; Start-Process "shell:AppsFolder\$($p.PackageFamilyName)!StudiumAutopilot"; Start-Sleep 4; Steps; Start-Sleep 15; Shot '1-app'; Copy-Item $file $Out; '== started'; Starts $from
Keys 0x5B, 0x57; Start-Sleep 2; Shot '2-first-opening'; Start-Sleep 6; [void][Probe.Mouse]::SetCursorPos(1500, 1200); Start-Sleep 1; Shot '3-light'; Down; '== all starts'; Starts $from
