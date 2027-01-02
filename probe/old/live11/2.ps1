param([string]$Out, [string]$Probe)
. "$Probe\data.ps1"; Clear-Desk; Meter $true; Start-App; Uni-Steps; foreach ($i in 1..4) { Start-Sleep 10; Loaded 'signed in, metered' }; Shot '1-after-login'
Meter $false; Front; Press '^Aktualisieren$' (App); foreach ($i in 1..4) { Start-Sleep 10; Loaded 'no longer metered, refreshed by hand' }; Shot '2-free'
