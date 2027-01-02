param([string]$Out, [string]$Probe)
. "$Probe\data.ps1"; Clear-Desk; Meter $false; Close-App; Remove-Item -Recurse -Force "$([Environment]::GetFolderPath('MyDocuments'))\Studium Autopilot" -ErrorAction SilentlyContinue; Get-AppxPackage *StudiumAutopilot* | Remove-AppxPackage; Install; Rate 6000000; Start-App; Tall; Uni-Steps; $slow = $false
foreach ($i in 1..120) { if (@(Files) -match 'Uebung 4') { break }; Start-Sleep -Milliseconds 500 }; Rate 300000; "$(Get-Date -Format HH:mm:ss) small files are in, slow line"; Shot '1-loading'; Meter $true
foreach ($i in 1..16) { Start-Sleep 10; "$(Get-Date -Format HH:mm:ss) $((Files | ? { $_ -notmatch 'Folien|Uebung' } | % { $_.Trim() }) -join '; ')" }; Shot '2-later'; Rate 20000000; Start-Sleep 15; Loaded 'fast again, still metered'

'--- the data limit'; Settings 'network-status'; Invoke-El '^Data usage for'; Start-Sleep 3; Shot '3-usage'; Names (SettingsWindow); Invoke-El '^Enter limit|^Set limit'; Start-Sleep 2; Shot '4-limit'; Names (SettingsWindow)
