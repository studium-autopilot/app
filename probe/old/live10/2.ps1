param([string]$Out, [string]$Probe)
. "$Probe\data.ps1"; Clear-Desk; Close-Settings; Settings 'network-status'; Invoke-El '^Properties for Ethernet'; Shot '1-properties'; Names (SettingsWindow) | ? { $_ -match 'etered|data' }
Flip 'metered'; Shot '2-metered'; Cost; Close-Settings
Start-App; Uni-Steps; foreach ($i in 1..8) { Start-Sleep 10; "$(Get-Date -Format HH:mm:ss)"; Files }; Shot '3-after-login'; Names (App) | Select-Object -First 40
Start-Process 'studiumautopilot://unterlagen'; Start-Sleep 5; Shot '4-documents'; Names (App)
