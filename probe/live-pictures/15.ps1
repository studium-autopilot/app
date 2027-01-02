# Round 15: the news off, and a try of the film: board open, scroll, tap, app.
param([string]$Out, [string]$Probe)
. "$Probe\store\lib.ps1"; Up; Start-Sleep 2; Click 730 489; Start-Sleep 4; Shot '1-off'; Click 817 380; Start-Sleep 2; Down; Start-Sleep 1
$a = '-hide_banner -loglevel error -y -f gdigrab -framerate 15 -t 40 -i desktop -c:v libx264 -preset ultrafast -crf 20 -pix_fmt yuv420p "' + "$Out\film.mp4" + '"'; $f = Start-Process C:\ff\bin\ffmpeg.exe $a -PassThru -WindowStyle Hidden; Start-Sleep 2
Up; Start-Sleep 5; Shot '2-board'; Names (Board) | Select-Object -First 30; Wheel 190 1000 -6; Start-Sleep 3; Shot '3-below'; Wheel 190 1000 30; Start-Sleep 2; Click 150 1060; Start-Sleep 8; "front: $([Fg]::Title())"; Shot '4-tapped'; [void]$f.WaitForExit(40000); (Get-Item "$Out\film.mp4").Length
