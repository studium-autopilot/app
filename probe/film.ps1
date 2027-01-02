# The film: taps with the app open, minimised and closed, then dark.
function Film($to, $seconds) { $a = '-hide_banner -loglevel error -y -f gdigrab -framerate 15 -t ' + $seconds + ' -i desktop -vf "crop=1560:1440:0:0,scale=1170:1080" -c:v libx264 -preset veryfast -crf 24 -pix_fmt yuv420p "' + $to + '"'; $script:film = Start-Process C:\ff\bin\ffmpeg.exe $a -PassThru -WindowStyle Hidden; Start-Sleep 2 }
function Glide($x, $y) { $c = [Windows.Forms.Cursor]::Position; foreach ($i in 1..20) { [void][Probe.Mouse]::SetCursorPos([int]($c.X + ($x - $c.X) * $i / 20), [int]($c.Y + ($y - $c.Y) * $i / 20)); Start-Sleep -Milliseconds 25 }; Start-Sleep -Milliseconds 400 }
function Tap($x, $y) { Glide $x $y; Click $x $y }
function Page { @(Names (App)) -match 'Document|Heading|Text' | Select-Object -First 4 }
