# Round 5: the four widgets with the demo's cards pinned on the up-to-date board, light.
param([string]$Out, [string]$Probe)
. "$Probe\boardlib.ps1"
Clear-Desk
function Up { for ($i = 0; $i -lt 3; $i++) { $b = Board; if ($b -and $b.Current.BoundingRectangle.Y -lt 100) { return }; Keys 0x5B, 0x57; Start-Sleep 5 } }
('*Widget*', '*WebExperience*' | % { Get-AppxPackage $_ } | % { "$($_.Name) $($_.Version)" }) -join ', '
Up; Shot '1-board'; foreach ($page in 1, 2, 3, 4) { Up; if ($page -eq 1) { Names (Board) | ? { $_ -match 'Button|Link' } | Select-Object -First 12 }
  $r = Press '^(Add widgets?|Pin widgets?|Add a widget)$' (Board); "$r"; if ($r -match 'nothing') { Click 255 150 }; Start-Sleep 3; if ($page -eq 1) { Shot '2-picker'; Names (Board) | Select-Object -First 30 }; Press '^Studium Autopilot$' (Board); Start-Sleep 1; Press "^Page $page$" (Board); Start-Sleep 1; if ($page -eq 2) { Shot '3-page' }; Press '^Pin$' (Board); Start-Sleep 2 }
Up; Start-Sleep 3; Shot '4-pinned'; Wheel 150 500 -5; Start-Sleep 1; Shot '5-below'; Wheel 150 500 -10; Start-Sleep 1; Shot '6-end'
Get-Process widgets -ErrorAction SilentlyContinue | % { "$($_.Path) $([int]($_.WorkingSet64/1MB)) MB" }
