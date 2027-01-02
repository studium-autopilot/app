param([string]$Out, [string]$Probe)
. "$Probe\data.ps1"; Clear-Desk; Cost; Tall; Front; Press '^Aktualisieren$' (App); "$(Get-Date -Format HH:mm:ss) refresh started, slow line"; Start-Sleep 4; Shot '1-loading'; Meter $true
foreach ($i in 1..13) { Start-Sleep 10; "$(Get-Date -Format HH:mm:ss) $((Files | ? { $_ -match 'Zusatz' } | % { $_.Trim() }) -join '; ')" }; Shot '2-later'
'--- where the data limit is'; Settings 'datausage'; Shot '3-datausage'; Names (SettingsWindow); Close-Settings; Settings 'network-ethernet'; Invoke-El 'data limit'; Start-Sleep 3; Shot '4-limit'; Names (SettingsWindow)
