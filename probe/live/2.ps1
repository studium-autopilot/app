# The same once Windows' first sign-in screen is gone.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; Clear-Desk
$v = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'; "$($v.ProductName) $($v.DisplayVersion) $($v.CurrentBuild).$($v.UBR)"
if (-not (App)) { Start-App }; Shot '0-app'; Steps; Start-Sleep 12
Start-Process 'studiumautopilot://einstellungen/darstellung'; Start-Sleep 6; Shot '1-darstellung'; '--- darstellung'; Names (App)
Start-Process 'studiumautopilot://einstellungen/quellen'; Start-Sleep 4; Shot '2-quellen'; '--- quellen'; Names (App)
"store app: $((Get-Process | ? { $_.Path -like 'C:\store*' } | Select-Object -First 1).Path)"
