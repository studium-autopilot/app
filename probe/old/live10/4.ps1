param([string]$Out, [string]$Probe)
. "$Probe\data.ps1"; Clear-Desk; Tall; Front; Press '^Seiten und Einstellungen' (App); Start-Sleep 2; Press '^Heute$' (App); Start-Sleep 3; Press '^Suchen$' (App); Start-Sleep 2; [Windows.Forms.SendKeys]::SendWait('Scan'); Start-Sleep 4; Shot '1-search'; (Names (App)) -match 'Scan|MB|Edit'
Cost; Press "Button '?.*Scan Lehrbuch|Scan Lehrbuch" (App); foreach ($i in 1..4) { Start-Sleep 4; Loaded 'tapped the 24 MB' }; Shot '2-tapped'; (Names (App)) -match 'Scan|MB'; Windows
'--- metered off, a slow line, metered on again while files load'; Meter $false; Rate 250000; Front; [Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 1; Press '^Aktualisieren$' (App); "$(Get-Date -Format HH:mm:ss) refresh started"; Start-Sleep 12; Shot '3-loading'; Meter $true
foreach ($i in 1..8) { Start-Sleep 10; Loaded "metered again, $($i * 10) s" }; Shot '4-later'; Rate 20000000; Start-Sleep 12; Loaded 'fast line, still metered'; Rate 3000000
