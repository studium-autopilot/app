param([string]$Out, [string]$Probe)
. "$Probe\data.ps1"; Clear-Desk; [Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 1; Front; Loaded 'before'; Cost
Press '^Aktualisieren$' (App); Start-Sleep 20; Loaded 'refreshed by hand, metered'
Press 'neue Unterlagen$' (App); Start-Sleep 4; Shot '1-new'; (Names (App)) -match 'Folien|Scan|Mitschrift|Skript|Uebung|MB'
Press '^Seiten und Einstellungen' (App); Start-Sleep 2; Shot '2-menu'; Names (App) | Select-Object -Last 30; Press '^Unterlagen' (App); Start-Sleep 4; Shot '3-documents'; Names (App)
Press 'Probekurs A' (App); Start-Sleep 3; Shot '4-course'; Names (App)
Press 'Scan Lehrbuch' (App); foreach ($i in 1..4) { Start-Sleep 5; Loaded 'tapped the 24 MB' }; Shot '5-tapped'; (Names (App)) -match 'Scan|MB'
