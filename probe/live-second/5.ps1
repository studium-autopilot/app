# Round 5: the film's rehearsal.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; . "$Probe\store\app.ps1"; . "$Probe\store\film.ps1"; "$(Get-Date)"; Down; [void][Probe.Mouse]::SetCursorPos(1400, 1250); Film "$Out\film.mp4" 75
Keys 0x5B, 0x57; Start-Sleep 5; Tap 180 670; Start-Sleep 5; "1 front '$([Fg]::Title())' board $(Seen)"; Shot '1-deadline'
Keys 0x5B, 0x57; Start-Sleep 4; Tap 500 310; Start-Sleep 5; "2 front '$([Fg]::Title())' board $(Seen)"; Shot '2-week'
$r = (App).Current.BoundingRectangle; Tap ([int]($r.Right - 24)) ([int]($r.Y + 14)); Start-Sleep 3; "closed: $(-not (App))"
Keys 0x5B, 0x57; Start-Sleep 4; Tap 180 290; Start-Sleep 9; "3 front '$([Fg]::Title())' board $(Seen)"; Shot '3-learn'
Keys 0x5B, 0x57; Start-Sleep 4; Tap 500 745; Start-Sleep 5; "4 front '$([Fg]::Title())' board $(Seen)"; Shot '4-today'
[void]$film.WaitForExit(60000); (Get-Item "$Out\film.mp4").Length
