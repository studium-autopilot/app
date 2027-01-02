# Round 5: the other three through the picker's pages, then the board.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
if (-not (Board)) { Clear-Desk; Keys 0x5B, 0x57; Start-Sleep 4 }
foreach ($page in 2, 3, 4) {
  if (-not ((Names) -match 'Pin widgets')) { Click 255 150; Start-Sleep 2 }
  Press '^Widget Probe$'; Start-Sleep 1; Press "^Page $page$"; Start-Sleep 1; Shot "1-page$page"; (Names) -match "ListItem 'Probe"; Press '^Pin$'; Start-Sleep 2 }
if ((Names) -match 'Pin widgets') { Press '^Close$'; Start-Sleep 2 }
if (-not (Board)) { Keys 0x5B, 0x57; Start-Sleep 4 }
Shot '2-board'; Names | Select-Object -First 60; Log | Select-Object -Skip 5
Get-Process | ? { $_.Path -like 'C:\fx*' } | % { "provider $($_.Id) $([int]($_.WorkingSet64/1MB)) MB private $([int]($_.PrivateMemorySize64/1MB)) MB" }
