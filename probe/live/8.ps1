# Round 8: the line for an old board, in the real app.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; "board $((Get-AppxPackage *WebExperience*).Version)"; "screen $([Disp]::Set(1920, 1440))"; Clear-Desk; $p = Get-AppxPackage *StudiumAutopilot*; "app $($p.PackageFullName)"
if (-not $p) { Install }; if (-not (App)) { Start-App }; Start-Process "shell:AppsFolder\$($p.PackageFamilyName)!StudiumAutopilot"; Start-Sleep 3; Shot '0-app'; if (Has 'Los geht') { Steps; Start-Sleep 12 }; Start-Process 'studiumautopilot://einstellungen/darstellung'; Start-Sleep 5; Shot '1-old-board'; Names (App) | ? { $_ -match 'Widget' }
