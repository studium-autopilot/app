# Round 4: pin our widgets, the app closed.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
"app running: $(@(Get-Process widgets -ErrorAction SilentlyContinue | ? { $_.Path -like 'C:\fx*' }).Count)"
$i = 0
foreach ($name in 'Frist', 'Link', 'Alt', 'Klein') {
  if (-not (Board)) { Keys 0x5B, 0x57; Start-Sleep 4 }
  Click 255 150; Start-Sleep 2; Press '^Widget Probe$'; Start-Sleep 1
  if ($i -eq 0) { Shot '1-group'; Names | Select-Object -Skip 16 -First 30 }
  Press "^$name"; Start-Sleep 2; Shot "2-$name"; Press '^Pin$'; Start-Sleep 3; $i++ }
Shot '3-pinned'; Names | Select-Object -First 60; Log
Get-Process | ? { $_.Path -like 'C:\fx*' } | % { "provider $($_.Id) $([int]($_.WorkingSet64/1MB)) MB private $([int]($_.PrivateMemorySize64/1MB)) MB" }
