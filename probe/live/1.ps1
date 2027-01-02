# The Store package on Windows 10: no row about widgets in Darstellung.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; "screen $([Disp]::Set(1920, 1440))"; Clear-Desk
$v = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'; "$($v.ProductName) $($v.DisplayVersion) $($v.CurrentBuild).$($v.UBR)"
Stop-Service w32time -ErrorAction SilentlyContinue; & tzutil.exe /s 'W. Europe Standard Time'; Set-Date '2026-11-16 08:30' | Out-Null
Install; Start-App; Shot '0-app'; Steps; Start-Sleep 12; Start-Process 'studiumautopilot://einstellungen/darstellung'; Start-Sleep 6; Shot '1-darstellung'; Names (App) | ? { $_ -match 'Gr..e|Farben|Widget' }; "store app: $((Get-Process | ? { $_.Path -like 'C:\store*' } | Select-Object -First 1).Path)"
Start-Process 'studiumautopilot://einstellungen/quellen'; Start-Sleep 4; Shot '2-quellen'; Names (App) | ? { $_ -match 'Gilt f' }
