# Round 7: what the service holds, then one plain card and three with one feature each.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
& powershell -NoProfile -ExecutionPolicy Bypass -File "$Probe\fx\build.ps1" -Out C:\tool | Select-Object -Last 2; Copy-Item C:\tool\widgets.exe C:\fx\app\tool.exe -Force
$c = "$Probe\live\cards"; Tool infos
$n = 0; foreach ($p in @(('Alt', 'plain'), ('Frist', 'svg'), ('Link', 'action'), ('Klein', 'background'))) { Tool card $p[0] "$c\$($p[1]).json" "$c\data.json" }
Tool infos; Show-Board; Start-Sleep 4; Shot '1-top'; Wheel 150 500 -5; Shot '2-below'; Names | ? { $_ -match 'Probe|Kontrolle|Hallo|BWL|Frist|SVG|trouble|Reload' } | Select-Object -First 40
Log | Select-Object -Last 16
