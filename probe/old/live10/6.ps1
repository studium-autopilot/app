param([string]$Out, [string]$Probe)
. "$Probe\data.ps1"; Clear-Desk; Meter $false; Tall; Front; Press '^Aktualisieren$' (App); "$(Get-Date -Format HH:mm:ss) refresh started, slow line"; Start-Sleep 4; Shot '1-loading'; Meter $true
foreach ($i in 1..13) { Start-Sleep 10; "$(Get-Date -Format HH:mm:ss) $((Files | ? { $_ -match 'Zusatz' } | % { $_.Trim() }) -join '; ')" }; Shot '2-later'

'--- the page with the switch, whole'; Settings 'network-status'; Names (SettingsWindow); Shot '5-status'
