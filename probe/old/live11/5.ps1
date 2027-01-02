param([string]$Out, [string]$Probe)
. "$Probe\data.ps1"; Clear-Desk; Meter $false; Close-App; Remove-Item -Recurse -Force "$([Environment]::GetFolderPath('MyDocuments'))\Studium Autopilot" -ErrorAction SilentlyContinue; Get-AppxPackage *StudiumAutopilot* | Remove-AppxPackage; Install; Rate 6000000; Start-App; Tall; Uni-Steps; $slow = $false
foreach ($i in 1..120) { if (@(Files) -match 'Skript knapp') { break }; Start-Sleep -Milliseconds 200 }; Rate 300000; "$(Get-Date -Format HH:mm:ss) small files are in, slow line"; Shot '1-loading'; Meter $true
foreach ($i in 1..16) { Start-Sleep 10; "$(Get-Date -Format HH:mm:ss) $((Files | ? { $_ -match 'Zusatz|Scan|gross' } | % { $_.Trim() }) -join '; ')" }; Shot '2-later'; Rate 20000000; Start-Sleep 15; Loaded 'fast again, still metered'
'--- the data limit'; Settings 'network-ethernet'; Invoke-El 'data limit'; Start-Sleep 3; Invoke-El '^Enter limit'; Start-Sleep 3; Shot '3-limit'; Names (SettingsWindow) | ? { $_ -notmatch ' MB|< 1' }
