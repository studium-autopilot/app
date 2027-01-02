# Round 2: what the service holds, then one plain card and three with one feature each.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
$c = "$Probe\live\cards"; Tool infos; Log | Select-Object -Last 5
foreach ($p in @(('Alt', 'plain'), ('Frist', 'svg'), ('Link', 'action'), ('Klein', 'background'))) { Tool card $p[0] "$c\$($p[1]).json" "$c\data.json" }
Tool infos; Log | Select-Object -Last 12
Show-Board; Start-Sleep 5; Shot '1-top'; Wheel 150 500 -5; Shot '2-below'
New-Item -ItemType Directory "$Out\round1" | Out-Null; Copy-Item C:\out\1\* "$Out\round1"; Get-Content "$Out\round1\log.txt", "$Out\round1\errors.txt" -Tail 40
